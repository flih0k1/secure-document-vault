// src/services/encryptionService.js - with timing breakdown
const CryptoUtils = require('../utils/crypto');
const fs = require('fs');
const path = require('path');

const keysDir = process.env.KEYS_DIR || './keys';
const vaultDir = process.env.VAULT_DIR || './vault';

class EncryptionService {
  /**
   * Hybrid Encryption: Encrypt file with AES, then encrypt AES key with RSA
   * @param {string} filePath - Path to original file
   * @param {string} mode - Encryption mode: 'CBC' or 'GCM'
   * @returns {Promise<Object>} Encryption result with metadata & timing breakdown
   */
  static async encryptFileHybrid(filePath, mode = 'CBC') {
    try {
      const startTotal = Date.now();

      // 1. Generate AES key
      const aesKey = CryptoUtils.generateAESKey();

      // 2. Generate output filename
      const fileName = path.basename(filePath);
      const encryptedFileName = `enc_${Date.now()}_${fileName}`;
      const encryptedPath = path.join(vaultDir, encryptedFileName);

      // 3. Encrypt file with AES (measure AES time only)
      const startAES = Date.now();
      let encryptionResult;
      if (mode.toUpperCase() === 'GCM') {
        encryptionResult = await CryptoUtils.encryptFileAES_GCM(
          filePath,
          encryptedPath,
          aesKey
        );
      } else {
        const iv = CryptoUtils.generateIV();
        encryptionResult = await CryptoUtils.encryptFileAES_CBC(
          filePath,
          encryptedPath,
          aesKey,
          iv
        );
      }
      const aesTime = Date.now() - startAES;

      // 4. Encrypt AES key with RSA public key (RSA timing)
      const publicKeyPath = path.join(keysDir, 'public_key.pem');
      const startRSA = Date.now();
      const encryptedAESKey = CryptoUtils.encryptAESKeyWithRSA(aesKey, publicKeyPath);
      const rsaTime = Date.now() - startRSA;

      // 5. Get file sizes (I/O metadata)
      const originalSize = fs.statSync(filePath).size;
      const encryptedSize = fs.statSync(encryptedPath).size;

      // 6. Total encryption time
      const encryptionTime = Date.now() - startTotal;

      // 7. Derive "other" time (I/O, internal overhead, etc.)
      const otherTime = Math.max(0, encryptionTime - (aesTime + rsaTime));

      return {
        success: true,
        originalPath: filePath,
        encryptedPath: encryptedPath,
        encryptedFileName: encryptedFileName,
        mode: mode.toUpperCase(),
        iv: encryptionResult.iv,
        authTag: encryptionResult.authTag || null,
        encryptedAESKey: encryptedAESKey,
        originalSize: originalSize,
        encryptedSize: encryptedSize,
        encryptionTime: encryptionTime,
        overhead: encryptedSize - originalSize,

        // timing breakdown per file
        timing: {
          aesTime,
          rsaTime,
          otherTime // kira-kira I/O + overhead lainnya
        }
      };

    } catch (error) {
      console.error('Hybrid encryption error:', error);
      throw new Error(`Hybrid encryption failed: ${error.message}`);
    }
  }

  // decryptFileHybrid tetap sama
  static async decryptFileHybrid(params) {
    try {
      const {
        encryptedPath,
        encryptedAESKey,
        mode,
        iv,
        authTag,
        originalName
      } = params;

      const startTime = Date.now();

      if (!iv || iv.length === 0) {
        throw new Error('IV is missing or empty');
      }

      const privateKeyPath = path.join(keysDir, 'private_key.pem');
      const aesKey = CryptoUtils.decryptAESKeyWithRSA(encryptedAESKey, privateKeyPath);

      const decryptedFileName = `dec_${Date.now()}_${originalName}`;
      const decryptedPath = path.join(vaultDir, 'temp', decryptedFileName);

      const tempDir = path.join(vaultDir, 'temp');
      if (!fs.existsSync(tempDir)) {
        fs.mkdirSync(tempDir, { recursive: true });
      }

      let decryptionResult;
      if (mode === 'AES_GCM') {
        if (!authTag) {
          throw new Error('AuthTag is required for GCM mode');
        }
        decryptionResult = await CryptoUtils.decryptFileAES_GCM(
          encryptedPath,
          decryptedPath,
          aesKey,
          iv,
          authTag
        );
      } else {
        decryptionResult = await CryptoUtils.decryptFileAES_CBC(
          encryptedPath,
          decryptedPath,
          aesKey,
          iv
        );
      }

      const decryptionTime = Date.now() - startTime;

      return {
        success: true,
        decryptedPath: decryptedPath,
        decryptionTime: decryptionTime,
        originalName: originalName
      };

    } catch (error) {
      console.error('Hybrid decryption error:', error);
      throw new Error(`Hybrid decryption failed: ${error.message}`);
    }
  }

  /**
   * Batch encryption for multiple files
   * @param {Array} files - Array of file objects
   * @param {string} mode - Encryption mode
   * @returns {Promise<Object>} Batch encryption result with breakdown
   */
  static async encryptBatch(files, mode = 'CBC') {
    const startBatch = Date.now();
    const results = [];
    const errors = [];

    // akumulator untuk breakdown
    let totalSize = 0;
    let totalAesTime = 0;
    let totalRsaTime = 0;
    let totalOtherTime = 0;

    for (const file of files) {
      try {
        const result = await this.encryptFileHybrid(file.path, mode);

        // akumulasi breakdown
        if (result.timing) {
          totalAesTime += result.timing.aesTime || 0;
          totalRsaTime += result.timing.rsaTime || 0;
          totalOtherTime += result.timing.otherTime || 0;
        }
        totalSize += result.originalSize || 0;

        results.push({
          originalName: file.originalname,
          ...result
        });
      } catch (error) {
        errors.push({
          file: file.originalname,
          error: error.message
        });
      }
    }

    const totalTime = Date.now() - startBatch;
    const totalFiles = files.length;
    const successCount = results.length;
    const failureCount = errors.length;

    // Hindari bagi 0
    const averageTimePerFile = totalFiles > 0 ? totalTime / totalFiles : 0;

    const throughputMBps = totalTime > 0
      ? (totalSize / (totalTime / 1000) / (1024 * 1024))
      : 0;

    // breakdown persentase
    const breakdown = {
      aes: {
        totalTime: totalAesTime,
        percentage: totalTime > 0 ? (totalAesTime / totalTime * 100).toFixed(2) + '%' : '0%'
      },
      rsa: {
        totalTime: totalRsaTime,
        percentage: totalTime > 0 ? (totalRsaTime / totalTime * 100).toFixed(2) + '%' : '0%'
      },
      other: {
        totalTime: totalOtherTime,
        percentage: totalTime > 0 ? (totalOtherTime / totalTime * 100).toFixed(2) + '%' : '0%'
      }
    };

    return {
      success: errors.length === 0,
      totalFiles,
      successCount,
      failureCount,
      results,
      errors,
      totalTime,
      averageTimePerFile,
      totalSize,
      throughput: `${throughputMBps.toFixed(2)} MB/s`,

      // inilah 3 kategori yang kamu mau
      breakdown
    };
  }

  static async verifyIntegrity(filePath, expectedHash) {
    try {
      const actualHash = await CryptoUtils.generateFileHash(filePath);
      const isValid = actualHash === expectedHash;

      return {
        success: true,
        isValid: isValid,
        expectedHash: expectedHash,
        actualHash: actualHash
      };
    } catch (error) {
      throw new Error(`Integrity verification failed: ${error.message}`);
    }
  }
}

module.exports = EncryptionService;