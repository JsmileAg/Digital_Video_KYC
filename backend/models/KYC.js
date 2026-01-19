const mongoose = require('mongoose');

// Define the KYC schema
const kycSchema = new mongoose.Schema({
  id: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  dob: {
    type: String,
    required: true
  },
  panCard: {
    type: String,
    required: true,
    uppercase: true,
    match: /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/ // PAN validation pattern
  },
  phoneNumber: {
    type: String,
    required: true,
    match: /^[0-9]{10}$/ // 10-digit phone validation
  },
  submittedAt: {
    type: Date,
    default: Date.now
  },
  status: {
    type: String,
    enum: ['submitted', 'verified', 'rejected', 'pending'],
    default: 'submitted'
  }
}, {
  timestamps: true // Adds createdAt and updatedAt automatically
});

// Create indexes for better query performance
kycSchema.index({ id: 1 });
kycSchema.index({ panCard: 1 });
kycSchema.index({ phoneNumber: 1 });
kycSchema.index({ submittedAt: -1 });

// Create and export the model
const KYC = mongoose.model('KYC', kycSchema);

module.exports = KYC;
