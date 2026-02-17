// src/middleware/upload.js

const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Tentukan folder tujuan penyimpanan file sementara
const UPLOAD_DIR = process.env.UPLOAD_FOLDER || path.join(__dirname, '..', '..', 'uploads');

// Pastikan folder penyimpanan sudah ada
if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR);
}

// Konfigurasi Multer Storage
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        // Menyimpan file sementara ke folder 'uploads'
        cb(null, UPLOAD_DIR); 
    },
    filename: (req, file, cb) => {
        // Menjaga nama file asli
        cb(null, file.originalname);
    }
});

// Konfigurasi Multer utama
const upload = multer({
    storage: storage,
    limits: { fileSize: 10 * 1024 * 1024 } // Batas ukuran file 10MB
});


// Export objek upload (multer)
module.exports = upload;