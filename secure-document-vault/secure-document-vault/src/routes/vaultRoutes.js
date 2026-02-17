const express = require('express');
const router = express.Router();
const vaultController = require('../controllers/vaultController');
const upload = require('../middleware/upload'); 

// 3. Mendefinisikan Rute API

// src/routes/vaultRoutes.js

// Rute POST: Untuk mengunggah (upload) file baru
// Menggunakan middleware 'upload' (bisa single() atau array() tergantung kebutuhan)
router.post('/upload', upload.single('files'), vaultController.uploadFile); // <-- ROUTE LAMA (SINGLE)
// Tambahkan route untuk multiple:
router.post('/upload-batch', upload.array('files', 100), vaultController.uploadBatch); // <-- ROUTE BARU

// Rute GET: Untuk menampilkan daftar (list) semua file
router.get('/list', vaultController.listFiles);

// Rute GET: Untuk mengunduh (download) file berdasarkan ID
router.get('/download/:id', vaultController.downloadFile);

// 8. DOWNLOAD BATCH INFO
// Menggunakan metode POST dan controller downloadBatchInfo
router.post('/download-batch', vaultController.downloadBatchInfo); 
// Catatan: Endpoint ini tidak memerlukan Multer karena hanya mengambil ID dari Body (JSON).

// Download batch via GET (alternative)
router.get('/download-batch', vaultController.downloadBatchGET);

// Rute DELETE: Untuk menghapus file berdasarkan ID
router.delete('/delete/:id', vaultController.deleteFile);

// Verify file integrity
router.get('/verify/:id', vaultController.verifyIntegrity);

// Get all versions of a file
router.get('/list-version', vaultController.listVersions);

// Restore a specific version
router.post('/restore-version', vaultController.restoreVersion);

// 4. Export Router agar bisa digunakan di server.js
module.exports = router;