const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course' },
  batch: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch' },
  enrollment: { type: mongoose.Schema.Types.ObjectId, ref: 'Enrollment' },
  receiptNumber: { type: String, unique: true, sparse: true },
  amount: { type: Number, required: true },
  discount: { type: Number, default: 0 },
  scholarship: { type: Number, default: 0 },
  date: { type: Date, default: Date.now, index: true },
  status: {
    type: String,
    enum: ['paid', 'unpaid', 'pending', 'reversed', 'refunded'],
    default: 'pending'
  },
  paymentMethod: {
    type: String,
    enum: ['cash', 'bank_transfer', 'instapay', 'card', 'other'],
    default: 'cash'
  },
  transactionRef: { type: String, unique: true, sparse: true }, // Prevents duplicate payment processing
  proofUrl: { type: String },
  type: { type: String, enum: ['payment', 'reversal', 'refund'], default: 'payment' },
  relatedPayment: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment' },
  reversalReason: { type: String },
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  note: { type: String }
}, { timestamps: true });

module.exports = mongoose.models.Payment || mongoose.model('Payment', paymentSchema);
