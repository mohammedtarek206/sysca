const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');
const Attendance = require('../models/Attendance');
const Payment = require('../models/Payment');
const Result = require('../models/Result');
const Submission = require('../models/Submission');
const Certificate = require('../models/Certificate');
const AuditLog = require('../models/AuditLog');
const { auth, authorize } = require('../middleware/auth');
const { parseEgyptianNationalId } = require('../utils/egyptianNationalId');
const {
  encryptSensitive,
  hmacFingerprint,
  maskNationalId,
  signPayload,
  verifySignedPayload
} = require('../utils/security');
const { logAudit } = require('../utils/auditLogger');
const { createNotification } = require('../utils/notifications');

async function generateStudentCode() {
  const year = new Date().getFullYear();
  for (let i = 0; i < 5; i++) {
    const code = `STU-${year}-${Math.floor(1000 + Math.random() * 9000)}`;
    const exists = await User.findOne({ studentCode: code }).select('_id');
    if (!exists) return code;
  }
  return `STU-${year}-${Date.now().toString().slice(-5)}`;
}

// Parse & validate Egyptian National ID (Admin only)
router.post('/parse-national-id', auth, authorize(['admin']), async (req, res) => {
  try {
    const { nationalId, excludeUserId } = req.body;
    const parsed = parseEgyptianNationalId(nationalId);
    if (!parsed.valid) {
      return res.status(400).json(parsed);
    }

    const hmac = hmacFingerprint(parsed.data.nationalId);
    const dupQuery = { nationalIdHmac: hmac };
    if (excludeUserId) {
      dupQuery._id = { $ne: excludeUserId };
    }
    const existing = await User.findOne(dupQuery).select('_id name studentCode');

    res.json({
      valid: true,
      isDuplicate: !!existing,
      duplicateUser: existing ? { id: existing._id, name: existing.name, studentCode: existing.studentCode } : null,
      data: parsed.data
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Public / authenticated Digital Student ID verification (never exposes sensitive info)
router.get('/verify-id/:token', async (req, res) => {
  try {
    const payload = verifySignedPayload(req.params.token);
    if (!payload || !payload.uid) {
      return res.status(400).json({ valid: false, message: 'Invalid or tampered student ID token' });
    }
    const student = await User.findById(payload.uid)
      .select('name studentCode studentStatus profileImage enrolledCourses role')
      .populate('enrolledCourses', 'name');
    if (!student || student.role !== 'student') {
      return res.status(404).json({ valid: false, message: 'Student not found' });
    }
    res.json({
      valid: student.studentStatus === 'active',
      student: {
        name: student.name,
        studentCode: student.studentCode,
        status: student.studentStatus,
        profileImage: student.profileImage || null,
        courses: (student.enrolledCourses || []).map(c => c.name)
      }
    });
  } catch (err) {
    res.status(500).json({ valid: false, message: err.message });
  }
});

// Get all users with optional role filtering (Admin only, or Instructor for their assigned students without sensitive fields)
router.get('/', auth, authorize(['admin', 'instructor']), async (req, res) => {
  try {
    const { role, status, search } = req.query;
    const filter = {};
    if (role) filter.role = role;
    if (status) filter.studentStatus = status;

    if (req.user.role === 'instructor') {
      // Trainers can only see students enrolled in their assigned courses, without national IDs or financial info
      const trainerCourses = await Course.find({ instructors: req.user.id }).select('_id');
      const courseIds = trainerCourses.map(c => c._id);
      filter.role = 'student';
      filter.enrolledCourses = { $in: courseIds };
    }

    if (search) {
      const regex = new RegExp(search, 'i');
      filter.$or = [{ name: regex }, { phone: regex }, { email: regex }, { studentCode: regex }];
    }

    const projection = req.user.role === 'admin'
      ? '-password'
      : 'name email phone role studentCode profileImage educationalLevel studentStatus enrolledCourses points level badges joiningDate';

    const users = await User.find(filter)
      .select(projection)
      .populate('enrolledCourses', 'name price')
      .populate('assignedCourses', 'name')
      .sort({ createdAt: -1 });
    res.json(users);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Get own profile
router.get('/profile', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id)
      .select('-password')
      .populate('enrolledCourses', 'name price duration mode')
      .populate('assignedCourses', 'name price duration mode');
    res.json(user);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Get Digital Student ID card data + signed QR token
router.get('/:id/digital-id', auth, async (req, res) => {
  try {
    if (req.user.role !== 'admin' && req.user.id !== req.params.id) {
      return res.status(403).json({ message: 'Access denied' });
    }
    const student = await User.findById(req.params.id)
      .select('name studentCode studentStatus profileImage enrolledCourses joiningDate role')
      .populate('enrolledCourses', 'name');
    if (!student) return res.status(404).json({ message: 'Student not found' });

    const qrToken = signPayload({
      uid: String(student._id),
      code: student.studentCode || String(student._id).slice(-6),
      iat: Date.now()
    });

    res.json({
      studentCode: student.studentCode || `STU-${String(student._id).slice(-6).toUpperCase()}`,
      name: student.name,
      status: student.studentStatus || 'active',
      profileImage: student.profileImage || null,
      joiningDate: student.joiningDate,
      courses: (student.enrolledCourses || []).map(c => c.name),
      qrToken
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Get Complete Student History & Timeline
router.get('/:id/history', auth, async (req, res) => {
  try {
    if (req.user.role === 'student' && req.user.id !== req.params.id) {
      return res.status(403).json({ message: 'Access denied' });
    }
    if (req.user.role === 'instructor') {
      // Verify trainer teaches at least one course this student is enrolled in
      const trainerCourses = await Course.find({ instructors: req.user.id }).select('_id');
      const trainerCourseIds = trainerCourses.map(c => String(c._id));
      const studentCheck = await User.findById(req.params.id).select('enrolledCourses');
      const teachesStudent = (studentCheck?.enrolledCourses || []).some(cid => trainerCourseIds.includes(String(cid)));
      if (!teachesStudent) {
        return res.status(403).json({ message: 'Access denied: student not in your assigned courses' });
      }
    }

    const selectFields = req.user.role === 'instructor'
      ? '-password -nationalIdEncrypted -nationalIdHmac -nationalIdMasked -adminNotes'
      : '-password';

    const student = await User.findById(req.params.id)
      .select(selectFields)
      .populate('enrolledCourses', 'name price duration mode')
      .populate('academicNotes.trainer', 'name')
      .populate('academicNotes.course', 'name');

    if (!student) return res.status(404).json({ message: 'Student not found' });

    const [enrollments, attendance, examResults, submissions, certificates, auditLogs] = await Promise.all([
      Enrollment.find({ student: req.params.id }).populate('course', 'name price').populate('batch', 'name code').sort({ enrollmentDate: -1 }),
      Attendance.find({ student: req.params.id }).populate('course', 'name').populate('session', 'title date').sort({ date: -1 }),
      Result.find({ student: req.params.id }).populate({ path: 'exam', select: 'title course maxScore date', populate: { path: 'course', select: 'name' } }).sort({ createdAt: -1 }),
      Submission.find({ student: req.params.id }).populate({ path: 'assignment', select: 'title course maxScore deadline', populate: { path: 'course', select: 'name' } }).sort({ submittedAt: -1 }),
      Certificate.find({ student: req.params.id }).populate('course', 'name').sort({ issueDate: -1 }),
      req.user.role === 'admin' || req.user.id === req.params.id
        ? AuditLog.find({ studentId: req.params.id }).sort({ timestamp: -1 }).limit(100)
        : Promise.resolve([])
    ]);

    // Trainers must NOT access student financial accounts
    let payments = [];
    let financialSummary = null;
    if (req.user.role === 'admin' || req.user.id === req.params.id) {
      payments = await Payment.find({ student: req.params.id }).populate('course', 'name').sort({ date: -1 });
      const totalRequired = enrollments.length > 0
        ? enrollments.filter(e => e.status !== 'dropped').reduce((s, e) => s + (e.finalFee ?? e.coursePrice ?? e.course?.price ?? 0), 0)
        : (student.enrolledCourses || []).reduce((s, c) => s + (c.price || 0), 0);
      const totalPaid = payments
        .filter(p => p.status === 'paid' && p.type === 'payment')
        .reduce((s, p) => s + (p.amount || 0), 0);
      const totalRefunded = payments
        .filter(p => (p.type === 'refund' || p.type === 'reversal') && p.status === 'paid')
        .reduce((s, p) => s + Math.abs(p.amount || 0), 0);
      const netPaid = totalPaid - totalRefunded;
      financialSummary = {
        totalRequired,
        totalPaid: netPaid,
        outstandingBalance: Math.max(0, totalRequired - netPaid)
      };
    }

    // Build chronological timeline
    const timeline = [];
    if (student.registrationDate) {
      timeline.push({ type: 'registration', title: 'تسجيل الطالب في النظام / Student Registered', date: student.registrationDate });
    }
    if (student.joiningDate) {
      timeline.push({ type: 'joining', title: 'تاريخ الانضمام للأكاديمية / Academy Joining Date', date: student.joiningDate });
    }
    if (student.activationDate) {
      timeline.push({ type: 'activation', title: 'تفعيل الحساب / Account Activated', date: student.activationDate });
    }
    if (student.firstLoginAt) {
      timeline.push({ type: 'first_login', title: 'أول تسجيل دخول / First Login', date: student.firstLoginAt });
    }
    if (student.lastLoginAt) {
      timeline.push({ type: 'last_login', title: 'آخر تسجيل دخول / Last Login', date: student.lastLoginAt });
    }

    enrollments.forEach(e => {
      timeline.push({
        type: 'enrollment',
        title: `تسجيل في كورس: ${e.course?.name || 'Course'}`,
        detail: `Status: ${e.status}${e.batch ? ` | Batch: ${e.batch.name}` : ''}`,
        date: e.enrollmentDate
      });
      if (e.actualStartDate) {
        timeline.push({ type: 'course_start', title: `بداية فعلية للكورس: ${e.course?.name || ''}`, date: e.actualStartDate });
      }
      if (e.completionDate) {
        timeline.push({ type: 'course_completion', title: `إتمام الكورس: ${e.course?.name || ''}`, date: e.completionDate });
      }
    });

    attendance.forEach(a => {
      timeline.push({
        type: 'attendance',
        title: `حضور (${a.status}) - ${a.course?.name || ''}`,
        detail: a.method === 'qr' ? 'QR Check-in' : 'Manual',
        date: a.checkInTime || a.date
      });
    });

    examResults.forEach(r => {
      timeline.push({
        type: 'exam',
        title: `امتحان: ${r.exam?.title || ''} (${r.score}/${r.maxScore || r.exam?.maxScore || 100})`,
        detail: r.passed ? 'Passed' : 'Attempted',
        date: r.submittedAt || r.createdAt
      });
    });

    submissions.forEach(s => {
      timeline.push({
        type: 'assignment',
        title: `تسليم واجب: ${s.assignment?.title || ''}`,
        detail: s.score !== undefined ? `Grade: ${s.score}/${s.assignment?.maxScore || 100}` : s.status,
        date: s.submittedAt
      });
    });

    payments.forEach(p => {
      timeline.push({
        type: 'payment',
        title: `${p.type === 'reversal' ? 'عكس عملية' : p.type === 'refund' ? 'استرداد' : 'دفعة مالية'}: ${p.amount} EGP`,
        detail: `${p.paymentMethod} | ${p.status}`,
        date: p.date
      });
    });

    certificates.forEach(c => {
      timeline.push({
        type: 'certificate',
        title: `شهادة إتمام: ${c.course?.name || ''} (${c.certificateId})`,
        detail: c.status === 'revoked' ? 'Revoked' : 'Active',
        date: c.issueDate
      });
    });

    auditLogs.forEach(l => {
      timeline.push({
        type: 'admin_action',
        title: `إجراء إداري: ${l.action}`,
        detail: l.reason || l.actorName || '',
        date: l.timestamp
      });
    });

    timeline.sort((a, b) => new Date(b.date) - new Date(a.date));

    const attSummary = {
      total: attendance.length,
      present: attendance.filter(a => a.status === 'present').length,
      late: attendance.filter(a => a.status === 'late').length,
      absent: attendance.filter(a => a.status === 'absent').length,
      excused: attendance.filter(a => a.status === 'excused').length
    };
    attSummary.percentage = attSummary.total > 0
      ? Math.round(((attSummary.present + attSummary.late) / attSummary.total) * 100)
      : 0;

    res.json({
      student,
      dates: {
        registrationDate: student.registrationDate,
        joiningDate: student.joiningDate,
        activationDate: student.activationDate,
        firstLoginAt: student.firstLoginAt,
        lastLoginAt: student.lastLoginAt
      },
      enrollments,
      attendance,
      attendanceSummary: attSummary,
      examResults,
      submissions,
      payments,
      financialSummary,
      certificates,
      auditLogs,
      timeline
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Create user (Admin only - for adding students/teachers)
router.post('/', auth, authorize(['admin']), async (req, res) => {
  try {
    const {
      name, email, phone, password, role, salary, commissionRate, assignedCourses,
      nationalId, dateOfBirth, gender, birthGovernorate, birthGovernorateCode,
      parentPhone, address, profileImage, educationalLevel, joiningDate,
      registrationDate, studentStatus, adminNotes
    } = req.body;

    const cleanEmail = String(email).toLowerCase().trim();
    let existingUser = await User.findOne({ email: cleanEmail });
    if (existingUser) return res.status(400).json({ message: 'User already exists with this email' });

    const userData = {
      name,
      email: cleanEmail,
      phone,
      password: password || '123456',
      role: role || 'student',
      salary,
      commissionRate,
      assignedCourses,
      parentPhone,
      address,
      profileImage,
      educationalLevel,
      studentStatus: studentStatus || 'active',
      adminNotes,
      registrationDate: registrationDate ? new Date(registrationDate) : new Date(),
      joiningDate: joiningDate ? new Date(joiningDate) : new Date(),
      activationDate: (studentStatus || 'active') === 'active' ? new Date() : undefined
    };

    if ((role || 'student') === 'student') {
      userData.studentCode = await generateStudentCode();
    }

    if (nationalId && String(nationalId).trim() !== '') {
      const parsed = parseEgyptianNationalId(nationalId);
      if (!parsed.valid) {
        return res.status(400).json({ message: parsed.error, errorCode: parsed.errorCode });
      }
      const hmac = hmacFingerprint(parsed.data.nationalId);
      const dup = await User.findOne({ nationalIdHmac: hmac }).select('_id name');
      if (dup) {
        return res.status(400).json({ message: 'National ID is already registered to another user' });
      }

      userData.nationalIdEncrypted = encryptSensitive(parsed.data.nationalId);
      userData.nationalIdHmac = hmac;
      userData.nationalIdMasked = maskNationalId(parsed.data.nationalId);
      userData.dateOfBirth = dateOfBirth ? new Date(dateOfBirth) : new Date(parsed.data.dateOfBirth);
      userData.gender = gender || parsed.data.gender;
      userData.birthGovernorate = birthGovernorate || parsed.data.birthGovernorate;
      userData.birthGovernorateCode = birthGovernorateCode || parsed.data.governorateCode;
    } else {
      if (dateOfBirth) userData.dateOfBirth = new Date(dateOfBirth);
      if (gender) userData.gender = gender;
      if (birthGovernorate) userData.birthGovernorate = birthGovernorate;
      if (birthGovernorateCode) userData.birthGovernorateCode = birthGovernorateCode;
    }

    const user = new User(userData);
    await user.save();

    // Mirroring: Update courses to include this new teacher
    if (assignedCourses && assignedCourses.length > 0) {
      await Course.updateMany(
        { _id: { $in: assignedCourses } },
        { $addToSet: { instructors: user._id } }
      );
    }

    await logAudit({
      action: 'USER_CREATED',
      targetType: 'User',
      targetId: user._id,
      studentId: user.role === 'student' ? user._id : undefined,
      changes: { name: user.name, role: user.role, studentCode: user.studentCode },
      req
    });

    res.status(201).json({
      message: 'User created successfully',
      user: {
        id: user._id,
        name: user.name,
        role: user.role,
        studentCode: user.studentCode,
        nationalIdMasked: user.nationalIdMasked
      }
    });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Update user (Admin or self)
router.put('/:id', auth, async (req, res) => {
  try {
    if (req.user.role !== 'admin' && req.user.id !== req.params.id) {
      return res.status(403).json({ message: 'Access denied' });
    }

    const targetUser = await User.findById(req.params.id);
    if (!targetUser) return res.status(404).json({ message: 'User not found' });

    const updates = { ...req.body };

    // Prevent non-admins from escalating privileges or editing admin-only fields
    if (req.user.role !== 'admin') {
      delete updates.role;
      delete updates.salary;
      delete updates.commissionRate;
      delete updates.studentStatus;
      delete updates.adminNotes;
      delete updates.points;
      delete updates.level;
      delete updates.badges;
      delete updates.assignedCourses;
      delete updates.enrolledCourses;
    }

    // Don't overwrite password with empty string
    if (!updates.password) {
      delete updates.password;
    } else {
      targetUser.password = updates.password;
      delete updates.password;
    }

    // Handle National ID update if provided
    if (updates.nationalId && String(updates.nationalId).trim() !== '') {
      const parsed = parseEgyptianNationalId(updates.nationalId);
      if (!parsed.valid) {
        return res.status(400).json({ message: parsed.error, errorCode: parsed.errorCode });
      }
      const hmac = hmacFingerprint(parsed.data.nationalId);
      const dup = await User.findOne({ nationalIdHmac: hmac, _id: { $ne: req.params.id } }).select('_id');
      if (dup) {
        return res.status(400).json({ message: 'National ID is already registered to another user' });
      }
      targetUser.nationalIdEncrypted = encryptSensitive(parsed.data.nationalId);
      targetUser.nationalIdHmac = hmac;
      targetUser.nationalIdMasked = maskNationalId(parsed.data.nationalId);
      if (!updates.dateOfBirth) targetUser.dateOfBirth = new Date(parsed.data.dateOfBirth);
      if (!updates.gender) targetUser.gender = parsed.data.gender;
      if (!updates.birthGovernorate) targetUser.birthGovernorate = parsed.data.birthGovernorate;
      if (!updates.birthGovernorateCode) targetUser.birthGovernorateCode = parsed.data.governorateCode;
      delete updates.nationalId;
    }

    // Track activationDate when status transitions to active
    if (updates.studentStatus === 'active' && targetUser.studentStatus !== 'active' && !targetUser.activationDate) {
      targetUser.activationDate = new Date();
    }

    Object.assign(targetUser, updates);
    await targetUser.save();

    // Mirroring: Sync with Course model if assignedCourses changed
    if (req.body.assignedCourses && targetUser.role === 'instructor') {
      await Course.updateMany(
        { instructors: targetUser._id },
        { $pull: { instructors: targetUser._id } }
      );
      await Course.updateMany(
        { _id: { $in: req.body.assignedCourses } },
        { $addToSet: { instructors: targetUser._id } }
      );
    }

    await logAudit({
      action: 'USER_UPDATED',
      targetType: 'User',
      targetId: targetUser._id,
      studentId: targetUser.role === 'student' ? targetUser._id : undefined,
      changes: updates,
      req
    });

    const safeUser = await User.findById(targetUser._id).select('-password');
    res.json(safeUser);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Enroll student in courses (Admin only) - preserves Enrollment history!
router.put('/:id/enroll', auth, authorize(['admin']), async (req, res) => {
  try {
    const { courses = [], batchId, discount = 0, scholarship = 0 } = req.body;
    const student = await User.findById(req.params.id);
    if (!student) return res.status(404).json({ message: 'Student not found' });

    const prevIds = (student.enrolledCourses || []).map(id => String(id));
    const nextIds = courses.map(id => String(id));

    // Mark removed courses as dropped in Enrollment history (never delete history)
    const removedIds = prevIds.filter(id => !nextIds.includes(id));
    if (removedIds.length > 0) {
      await Enrollment.updateMany(
        { student: student._id, course: { $in: removedIds }, status: 'active' },
        { status: 'dropped' }
      );
    }

    // Create Enrollment records for newly added courses
    const addedIds = nextIds.filter(id => !prevIds.includes(id));
    for (const cid of addedIds) {
      const courseDoc = await Course.findById(cid);
      if (!courseDoc) continue;
      const finalFee = Math.max(0, (courseDoc.price || 0) - Number(discount || 0) - Number(scholarship || 0));
      await Enrollment.create({
        student: student._id,
        course: cid,
        batch: batchId || undefined,
        enrollmentDate: new Date(),
        actualStartDate: courseDoc.startDate || new Date(),
        status: 'active',
        coursePrice: courseDoc.price || 0,
        discount: Number(discount || 0),
        scholarship: Number(scholarship || 0),
        finalFee
      });

      await createNotification({
        recipient: student._id,
        title: 'تم تسجيلك في كورس جديد / New Course Enrollment',
        message: `تم تسجيلك بنجاح في كورس ${courseDoc.name}`,
        type: 'success'
      });
    }

    student.enrolledCourses = nextIds;
    await student.save();

    await logAudit({
      action: 'STUDENT_ENROLLMENT_UPDATED',
      targetType: 'User',
      targetId: student._id,
      studentId: student._id,
      changes: { addedCourses: addedIds, removedCourses: removedIds },
      req
    });

    const updated = await User.findById(student._id).select('-password').populate('enrolledCourses', 'name price');
    res.json(updated);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Add trainer academic note on a student
router.post('/:id/academic-notes', auth, authorize(['admin', 'instructor']), async (req, res) => {
  try {
    const { note, courseId } = req.body;
    if (!note) return res.status(400).json({ message: 'Note is required' });

    const student = await User.findById(req.params.id);
    if (!student) return res.status(404).json({ message: 'Student not found' });

    if (req.user.role === 'instructor' && courseId) {
      const course = await Course.findOne({ _id: courseId, instructors: req.user.id });
      if (!course) return res.status(403).json({ message: 'Access denied: not assigned to this course' });
    }

    student.academicNotes.push({
      trainer: req.user.id,
      course: courseId || undefined,
      note,
      createdAt: new Date()
    });
    await student.save();

    await logAudit({
      action: 'ACADEMIC_NOTE_ADDED',
      targetType: 'User',
      targetId: student._id,
      studentId: student._id,
      changes: { courseId },
      req
    });

    res.status(201).json(student.academicNotes);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Delete user (Admin only)
router.delete('/:id', auth, authorize(['admin']), async (req, res) => {
  try {
    const user = await User.findByIdAndDelete(req.params.id);
    await logAudit({
      action: 'USER_DELETED',
      targetType: 'User',
      targetId: req.params.id,
      changes: { name: user?.name, role: user?.role },
      req
    });
    res.json({ message: 'User deleted successfully' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
