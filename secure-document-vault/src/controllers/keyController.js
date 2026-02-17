// src/controllers/keyController.js - COMPLETE VERSION
const { generateKeys } = require('../utils/generateKeys');
const fs = require('fs');
const path = require('path');

const keysDir = process.env.KEYS_DIR || './keys';

class KeyController {
  // Generate new RSA key pair
  static async generateKeys(req, res) {
    try {
      const { keySize } = req.body;
      const size = keySize || 2048;

      if (![2048, 3072, 4096].includes(size)) {
        return res.status(400).json({
          success: false,
          message: 'Ukuran kunci harus 2048, 3072, atau 4096'
        });
      }

      const result = generateKeys(size);

      res.json({
        success: true,
        message: `Pasangan kunci RSA-${size} berhasil dibuat`,
        keySize: size,
        publicKey: result.publicKey,          // untuk Postman test
        privateKey: result.privateKey,        // untuk Postman test
        publicKeyPath: result.publicKeyPath,  // tetap ada kalau kamu butuh
        privateKeyPath: result.privateKeyPath,
        warning: 'Jaga kerahasiaan kunci pribadi Anda dan jangan pernah membagikannya!'
      });

    } catch (error) {
      console.error('Key generation error:', error);
      res.status(500).json({
        success: false,
        message: 'Pembuatan kunci gagal',
        error: error.message
      });
    }
  }

  // Get public key (TAMBAHAN INI)
  static async getPublicKey(req, res) {
    try {
      const publicKeyPath = path.join(keysDir, 'public_key.pem');

      if (!fs.existsSync(publicKeyPath)) {
        return res.status(404).json({
          success: false,
          message: 'Kunci publik tidak ditemukan. Hasilkan kunci terlebih dahulu.'
        });
      }

      const publicKey = fs.readFileSync(publicKeyPath, 'utf8');

      res.json({
        success: true,
        publicKey: publicKey
      });

    } catch (error) {
      console.error('Get public key error:', error);
      res.status(500).json({
        success: false,
        message: 'Gagal mendapatkan kunci publik',
        error: error.message
      });
    }
  }

  // Check if keys exist
  static async checkKeys(req, res) {
    try {
      const publicKeyPath = path.join(keysDir, 'public_key.pem');
      const privateKeyPath = path.join(keysDir, 'private_key.pem');

      const publicKeyExists = fs.existsSync(publicKeyPath);
      const privateKeyExists = fs.existsSync(privateKeyPath);

      res.json({
        success: true,
        keysExist: publicKeyExists && privateKeyExists,
        publicKeyExists,
        privateKeyExists,
        message: (publicKeyExists && privateKeyExists) 
          ? 'Kunci sudah siap' 
          : 'Buat kunci terlebih dahulu menggunakan POST /keys/generate'
      });

    } catch (error) {
      console.error('Check keys error:', error);
      res.status(500).json({
        success: false,
        message: 'Gagal memeriksa kunci',
        error: error.message
      });
    }
  }
}

module.exports = KeyController;