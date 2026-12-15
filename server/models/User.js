const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  phone: { type: String, required: true, trim: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['admin', 'instructor', 'student'], default: 'student' },

  // Instructor fields
  salary: { type: Number, default: 0 },
  commissionRate: { type: Number, default: 0 },
  assignedCourses: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Course' }],

  // Student identification & demographics
  studentCode: { type: String, unique: true, sparse: true },
  nationalIdEncrypted: { type: String, select: false },
  nationalIdHmac: { type: String, unique: true, sparse: true, select: false },
  nationalIdMasked: { type: String },
  dateOfBirth: { type: Date },
  gender: { type: String, enum: ['male', 'female', ''], default: '' },
  birthGovernorate: { type: String },
  birthGovernorateCode: { type: String },
  parentPhone: { type: String },
  address: { type: String },
  profileImage: { type: String },
  educationalLevel: { type: String },
  studentStatus: {
    type: String,
    enum: ['active', 'inactive', 'suspended', 'graduated', 'pending'],
    default: 'active'
  },
  adminNotes: { type: String },

  // Distinct student journey timestamps (never interchangeable)
  registrationDate: { type: Date, default: Date.now },
  joiningDate: { type: Date },
  activationDate: { type: Date },
  firstLoginAt: { type: Date },
  lastLoginAt: { type: Date },

  // Security & login tracking
  failedLoginAttempts: { type: Number, default: 0 },
  lockUntil: { type: Date },

  // Enrollments (backward-compatible array + detailed Enrollment model)
  enrolledCourses: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Course' }],

  // Trainer academic notes on student
  academicNotes: [{
    trainer: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course' },
    note: { type: String, required: true },
    createdAt: { type: Date, default: Date.now }
  }],

  // Gamification
  points: { type: Number, default: 0 },
  level: { type: Number, default: 1 },
  badges: [{ type: String }]
}, { timestamps: true });

// Hash password before saving
userSchema.pre('save', async function() {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 10);
});

module.exports = mongoose.models.User || mongoose.model('User', userSchema);
