// src/routes/keyRoutes.js
const express = require('express');
const router = express.Router();
const KeyController = require('../controllers/keyController');

// Generate RSA key pair
router.post('/generate', KeyController.generateKeys);

// Get public key (PASTIKAN ADA INI)
router.get('/public', KeyController.getPublicKey);

// Check if keys exist
router.get('/check', KeyController.checkKeys);

module.exports = router;