const mongoose = require('mongoose');

const applicationSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Application name is required'],
      trim: true,
    },
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    // Only the SHA-256 hash of the agent key is stored; plaintext is returned once at
    // creation/rotation. Deployments must rotate keys issued before this change.
    agentKeyHash: {
      type: String,
      unique: true,
      required: true,
      select: false,
    },
    lastSeenAt: { type: Date, default: null },
    description: String,
    url: String,
    language: {
      type: String,
      enum: ['javascript', 'python', 'java', 'php', 'go', 'other'],
    },
    framework: String,
    environment: {
      type: String,
      enum: ['development', 'staging', 'production'],
      default: 'development',
    },
    status: {
      type: String,
      enum: ['active', 'inactive', 'archived'],
      default: 'inactive',
    },
    isMonitoring: { type: Boolean, default: false },
    threatLevel: {
      type: String,
      enum: ['critical', 'high', 'medium', 'low', 'none'],
      default: 'none',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Application', applicationSchema);
