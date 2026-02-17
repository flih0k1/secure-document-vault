// src/routes/cryptoRoutes.js
const express = require('express');
const router = express.Router();
const CryptoController = require('../controllers/cryptoController');
const upload = require('../middleware/upload');

// Encrypt file with hybrid encryption
router.post('/encrypt-hybrid', upload.single('file'), CryptoController.encryptHybrid);

// Decrypt file
router.post('/decrypt-hybrid', CryptoController.decryptHybrid);

// Compare CBC vs GCM modes
router.post('/compare-modes', upload.single('file'), CryptoController.compareModes);

// Benchmark batch encryption
router.post('/benchmark-batch', upload.array('files', 20), CryptoController.benchmarkBatch);

// Analyze encryption overhead
router.post('/analyze-overhead', upload.array('files', 20), CryptoController.analyzeOverhead);


module.exports = router;