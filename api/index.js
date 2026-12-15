const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const dotenv = require('dotenv');

dotenv.config();

const app = express();

// Middleware
const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:3000',
  process.env.CLIENT_URL,
].filter(Boolean);

app.use(cors({
  origin: true,
  credentials: true,
}));
app.use(express.json());

// Database Connection Middleware for Vercel Serverless
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/academy_db';
let cachedConn = null;

const connectDB = async (req, res, next) => {
  try {
    if (mongoose.connection.readyState >= 1) {
      return next();
    }

    if (!cachedConn) {
      cachedConn = mongoose.connect(MONGO_URI);
    }

    await cachedConn;
    next();
  } catch (err) {
    console.error('Database connection error:', err);
    res.status(500).json({ message: 'Database connection failed', details: err.message });
  }
};

app.use(connectDB);

// Routes
const authRouter = require('../server/routes/auth');
const usersRouter = require('../server/routes/users');
const coursesRouter = require('../server/routes/courses');
const batchesRouter = require('../server/routes/batches');
const sessionsRouter = require('../server/routes/sessions');
const portalRouter = require('../server/routes/portal');
const paymentsRouter = require('../server/routes/payments');
const attendanceRouter = require('../server/routes/attendance');
const statsRouter = require('../server/routes/stats');
const hallsRouter = require('../server/routes/halls');
const reportsRouter = require('../server/routes/reports');
const messagesRouter = require('../server/routes/messages');
const examsRouter = require('../server/routes/exams');
const assignmentsRouter = require('../server/routes/assignments');
const expensesRouter = require('../server/routes/expenses');
const materialsRouter = require('../server/routes/materials');
const certificatesRouter = require('../server/routes/certificates');
const notificationsRouter = require('../server/routes/notifications');
const gamificationRouter = require('../server/routes/gamification');
const securityRouter = require('../server/routes/security');

app.use(['/api/auth', '/auth'], authRouter);
app.use(['/api/users', '/users'], usersRouter);
app.use(['/api/courses', '/courses'], coursesRouter);
app.use(['/api/batches', '/batches'], batchesRouter);
app.use(['/api/sessions', '/sessions'], sessionsRouter);
app.use(['/api/portal', '/portal'], portalRouter);
app.use(['/api/payments', '/payments'], paymentsRouter);
app.use(['/api/attendance', '/attendance'], attendanceRouter);
app.use(['/api/stats', '/stats'], statsRouter);
app.use(['/api/halls', '/halls'], hallsRouter);
app.use(['/api/reports', '/reports'], reportsRouter);
app.use(['/api/messages', '/messages'], messagesRouter);
app.use(['/api/exams', '/exams'], examsRouter);
app.use(['/api/assignments', '/assignments'], assignmentsRouter);
app.use(['/api/expenses', '/expenses'], expensesRouter);
app.use(['/api/materials', '/materials'], materialsRouter);
app.use(['/api/certificates', '/certificates'], certificatesRouter);
app.use(['/api/notifications', '/notifications'], notificationsRouter);
app.use(['/api/gamification', '/gamification'], gamificationRouter);
app.use(['/api/security', '/security'], securityRouter);

// Root route for health check
app.get(['/api/health', '/health'], (req, res) => {
  const dbStatus = mongoose.connection.readyState === 1 ? 'Connected' : 'Disconnected';
  res.json({
    status: 'Server is running',
    database: dbStatus,
    timestamp: new Date().toISOString(),
    env: {
      hasMongoUri: !!process.env.MONGO_URI,
      nodeEnv: process.env.NODE_ENV
    }
  });
});

// One-time Database Initialization (Seeding)
app.get(['/api/init-db', '/init-db'], async (req, res) => {
  try {
    const User = require('../server/models/User');
    const email = 'admin@academy.com';

    let admin = await User.findOne({ email });
    if (admin) {
      return res.json({ message: 'Admin user already exists.' });
    }

    admin = new User({
      name: 'المدير العام',
      email: email,
      phone: '01012345678',
      password: 'admin123',
      role: 'admin'
    });

    await admin.save();
    res.json({ message: 'Admin user created successfully!', email: admin.email });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/', (req, res) => {
  res.send('Academy API is running properly...');
});

const PORT = process.env.PORT || 5000;

if (process.env.NODE_ENV !== 'production' || !process.env.VERCEL) {
  mongoose.connect(MONGO_URI)
    .then(() => {
      console.log('Connected to MongoDB');
      app.listen(PORT, () => console.log(`Server running locally on port ${PORT}`));
    })
    .catch(err => console.log('MongoDB connection error:', err));
}

module.exports = app;
