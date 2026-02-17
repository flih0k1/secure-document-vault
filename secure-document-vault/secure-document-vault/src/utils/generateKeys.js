// src/utils/generateKeys.js - VERSI FINAL TERKOREKSI

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// --- Tentukan lokasi kunci (Public dan Private) ---
const KEY_DIR = process.env.KEYS_DIR || './keys';
const PUBLIC_KEY_PATH = path.join(KEY_DIR, 'public.pem');   // <-- DIKOREKSI
const PRIVATE_KEY_PATH = path.join(KEY_DIR, 'private.pem'); // <-- DIKOREKSI

/**
 * Memeriksa apakah kunci RSA sudah ada.
 */
function checkKeys() {
    return fs.existsSync(PUBLIC_KEY_PATH) && fs.existsSync(PRIVATE_KEY_PATH);
}

/**
 * Menghasilkan pasangan kunci RSA baru dan menyimpannya ke public.pem dan private.pem.
 * @param {number} keySize - Ukuran kunci (default 2048).
 */
function generateKeys(keySize = 2048) {
    console.log(`🔑 Generating RSA-${keySize} key pair...`);
    
    // 1. Buat direktori 'keys' jika belum ada
    if (!fs.existsSync(KEY_DIR)) {
        fs.mkdirSync(KEY_DIR, { recursive: true });
        console.log(`✅ Created keys directory: ${KEY_DIR}`);
    }

    // 2. Generate Key Pair (Synchronous, lebih mudah untuk setup script)
    const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
        modulusLength: keySize,
        publicKeyEncoding: {
            type: 'spki',
            format: 'pem'
        },
        privateKeyEncoding: {
            type: 'pkcs8',
            format: 'pem'
        }
    });

    // 3. Simpan kunci ke file
    fs.writeFileSync(PUBLIC_KEY_PATH, publicKey);
    fs.writeFileSync(PRIVATE_KEY_PATH, privateKey);

    console.log(`✅ Public key saved to: ${PUBLIC_KEY_PATH}`);
    console.log(`✅ Private key saved to: ${PRIVATE_KEY_PATH}`);
    console.log(`⚠️  IMPORTANT: Keep private.pem secure and never share it!`);
    
    return {
        keySize: keySize,
        publicKey,
        privateKey,
        publicKeyPath: PUBLIC_KEY_PATH,
        privateKeyPath: PRIVATE_KEY_PATH
    };
}


// Run jika dieksekusi langsung dari terminal
if (require.main === module) {
    const keySize = process.argv[2] ? parseInt(process.argv[2]) : 2048;
    
    if (![2048, 3072, 4096].includes(keySize)) {
        console.error('❌ Ukuran kunci harus 2048, 3072, atau 4096.');
        process.exit(1);
    }
    
    // Check duplikasi sebelum generate
    if (checkKeys()) {
         console.warn(`⚠️ Kunci RSA sudah ada. Menghapus dan membuat kunci baru...`);
         fs.unlinkSync(PUBLIC_KEY_PATH);
         fs.unlinkSync(PRIVATE_KEY_PATH);
    }

    generateKeys(keySize);
}

// 4. Export fungsi untuk digunakan oleh controller dan service
module.exports = {
    generateKeys,
    checkKeys
};