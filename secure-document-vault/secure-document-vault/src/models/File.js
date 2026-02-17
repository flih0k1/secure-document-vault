// src/models/File.js - UPDATED WITH VERSIONING
const mongoose = require('mongoose');

const fileSchema = new mongoose.Schema({
  originalName: {
    type: String,
    required: true,
    index: true  // ← Index untuk query by name
  },
  encryptedName: {
    type: String,
    required: true,
    unique: true
  },
  mimeType: {
    type: String,
    required: true
  },
  size: {
    type: Number,
    required: true
  },
  encryptedSize: {
    type: Number
  },
  hash: {
    type: String,
    required: true,
    index: true  // ← HANYA INDEX, BUKAN UNIQUE
  },
  encryptionMode: {
    type: String,
    enum: ['NONE', 'AES_CBC', 'AES_GCM'],
    default: 'NONE'
  },
  iv: String,
  authTag: String,
  encryptedAESKey: String,
  storagePath: {
    type: String,
    required: true
  },
  
  // ===== VERSIONING FIELDS (NEW) =====
  version: {
    type: Number,
    default: 1,
    required: true
  },
  isActive: {
    type: Boolean,
    default: true,
    index: true  // ← Index untuk query active version
  },
  
  uploadedAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Compound index untuk query version by filename
fileSchema.index({ originalName: 1, version: -1 });

// Compound index untuk query active files
fileSchema.index({ originalName: 1, isActive: 1 });

module.exports = mongoose.model('File', fileSchema);