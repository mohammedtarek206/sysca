const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { auth } = require('../middleware/auth');
const { logAudit } = require('../utils/auditLogger');
const router = express.Router();

// Register (Self-registration defaults to student; admin role cannot be self-assigned)
router.post('/register', async (req, res) => {
  try {
    const { name, email, phone, password } = req.body;
    if (!name || !email || !phone || !password) {
      return res.status(400).json({ message: 'All fields are required' });
    }

    let user = await User.findOne({ email: String(email).toLowerCase().trim() });
    if (user) return res.status(400).json({ message: 'User already exists' });

    const now = new Date();
    const studentCode = `STU-${now.getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    user = new User({
      name,
      email: String(email).toLowerCase().trim(),
      phone,
      password,
      role: 'student',
      studentCode,
      registrationDate: now,
      activationDate: now,
      firstLoginAt: now,
      lastLoginAt: now
    });
    await user.save();

    await logAudit({
      actor: user._id,
      actorName: user.name,
      actorRole: user.role,
      action: 'USER_REGISTERED',
      targetType: 'User',
      targetId: user._id,
      studentId: user._id,
      req
    });

    const token = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET || 'secret', { expiresIn: '1d' });
    res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        role: user.role,
        studentCode: user.studentCode,
        profileImage: user.profileImage
      }
    });
  } catch (err) {
    console.error('Registration Error:', err);
    res.status(500).json({ message: 'Internal Server Error', error: err.message });
  }
});

// Login with activity & failed-attempt tracking
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const user = await User.findOne({ email: String(email).toLowerCase().trim() });
    if (!user) {
      await logAudit({
        action: 'LOGIN_FAILED',
        targetType: 'Auth',
        changes: { email: String(email).toLowerCase().trim(), reason: 'USER_NOT_FOUND' },
        req
      });
      return res.status(400).json({ message: 'Invalid credentials (U)' });
    }

    // Check temporary lockout
    if (user.lockUntil && user.lockUntil > new Date()) {
      const waitMins = Math.ceil((user.lockUntil.getTime() - Date.now()) / 60000);
      return res.status(429).json({
        message: `Account temporarily locked due to failed attempts. Try again in ${waitMins} minute(s).`
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      const nextAttempts = (user.failedLoginAttempts || 0) + 1;
      const updateFields = { failedLoginAttempts: nextAttempts };
      if (nextAttempts >= 5) {
        updateFields.lockUntil = new Date(Date.now() + 15 * 60 * 1000); // 15 min lock
      }
      await User.updateOne({ _id: user._id }, { $set: updateFields });

      await logAudit({
        actor: user._id,
        actorName: user.name,
        actorRole: user.role,
        action: 'LOGIN_FAILED',
        targetType: 'User',
        targetId: user._id,
        changes: { attempts: nextAttempts },
        req
      });
      return res.status(400).json({ message: 'Invalid credentials (P)' });
    }

    const now = new Date();
    const loginUpdates = {
      failedLoginAttempts: 0,
      lastLoginAt: now
    };
    if (!user.firstLoginAt) {
      loginUpdates.firstLoginAt = now;
    }
    if (!user.activationDate && (user.studentStatus || 'active') === 'active') {
      loginUpdates.activationDate = now;
    }
    await User.updateOne(
      { _id: user._id },
      { $set: loginUpdates, $unset: { lockUntil: '' } }
    );

    await logAudit({
      actor: user._id,
      actorName: user.name,
      actorRole: user.role,
      action: 'LOGIN_SUCCESS',
      targetType: 'User',
      targetId: user._id,
      studentId: user.role === 'student' ? user._id : undefined,
      req
    });

    const token = jwt.sign(
      { id: user._id, role: user.role },
      process.env.JWT_SECRET || 'secret',
      { expiresIn: '1d' }
    );

    res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        role: user.role,
        studentCode: user.studentCode,
        profileImage: user.profileImage
      }
    });
  } catch (err) {
    console.error('CRITICAL LOGIN ERROR:', err);
    res.status(500).json({
      message: 'Login Error: ' + err.message,
      stack: process.env.NODE_ENV === 'production' ? null : err.stack
    });
  }
});

// Get current user profile
router.get('/me', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(user);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
