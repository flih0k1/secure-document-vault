// src/utils/crypto.js
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

class CryptoUtils {
  // Generate SHA-256 hash of file
  static generateFileHash(filePath) {
    return new Promise((resolve, reject) => {
      const hash = crypto.createHash('sha256');
      const stream = fs.createReadStream(filePath);
      
      stream.on('data', (chunk) => hash.update(chunk));
      stream.on('end', () => resolve(hash.digest('hex')));
      stream.on('error', reject);
    });
  }

  // Generate AES-256 key
  static generateAESKey() {
    return crypto.randomBytes(32); // 256 bits
  }

  // Generate IV for AES
  static generateIV() {
    return crypto.randomBytes(16); // 128 bits
  }

  // Encrypt file with AES-256-CBC
  static encryptFileAES_CBC(inputPath, outputPath, key, iv) {
    return new Promise((resolve, reject) => {
      try {
        const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
        const input = fs.createReadStream(inputPath);
        const output = fs.createWriteStream(outputPath);

        let hasError = false;

        cipher.on('error', (err) => {
          hasError = true;
          reject(err);
        });

        input.on('error', (err) => {
          hasError = true;
          reject(err);
        });

        output.on('error', (err) => {
          hasError = true;
          reject(err);
        });

        output.on('finish', () => {
          if (!hasError) {
            resolve({
              success: true,
              encryptedPath: outputPath,
              iv: iv.toString('hex')
              // CBC mode does NOT have authTag
            });
          }
        });

        input.pipe(cipher).pipe(output);

      } catch (error) {
        reject(error);
      }
    });
  }

  // Encrypt file with AES-256-GCM
  static encryptFileAES_GCM(inputPath, outputPath, key) {
    return new Promise((resolve, reject) => {
      try {
        const iv = crypto.randomBytes(16);
        const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
        
        const input = fs.createReadStream(inputPath);
        const output = fs.createWriteStream(outputPath);

        let hasError = false;

        cipher.on('error', (err) => {
          hasError = true;
          reject(err);
        });

        input.on('error', (err) => {
          hasError = true;
          reject(err);
        });

        output.on('error', (err) => {
          hasError = true;
          reject(err);
        });

        output.on('finish', () => {
          if (!hasError) {
            try {
              const authTag = cipher.getAuthTag();
              resolve({
                success: true,
                encryptedPath: outputPath,
                iv: iv.toString('hex'),
                authTag: authTag.toString('hex')
              });
            } catch (err) {
              reject(new Error('Gagal mendapatkan tag otentikasi: ' + err.message));
            }
          }
        });

        input.pipe(cipher).pipe(output);

      } catch (error) {
        reject(error);
      }
    });
  }

  // Decrypt file with AES-256-CBC
  static decryptFileAES_CBC(inputPath, outputPath, key, iv) {
    return new Promise((resolve, reject) => {
      try {
        const decipher = crypto.createDecipheriv('aes-256-cbc', key, Buffer.from(iv, 'hex'));
        const input = fs.createReadStream(inputPath);
        const output = fs.createWriteStream(outputPath);

        let hasError = false;

        decipher.on('error', (err) => {
          hasError = true;
          reject(err);
        });

        input.on('error', (err) => {
          hasError = true;
          reject(err);
        });

        output.on('error', (err) => {
          hasError = true;
          reject(err);
        });

        output.on('finish', () => {
          if (!hasError) {
            resolve({
              success: true,
              decryptedPath: outputPath
            });
          }
        });

        input.pipe(decipher).pipe(output);

      } catch (error) {
        reject(error);
      }
    });
  }

  // Decrypt file with AES-256-GCM
  static decryptFileAES_GCM(inputPath, outputPath, key, iv, authTag) {
    return new Promise((resolve, reject) => {
      try {
        const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'hex'));
        decipher.setAuthTag(Buffer.from(authTag, 'hex'));
        
        const input = fs.createReadStream(inputPath);
        const output = fs.createWriteStream(outputPath);

        let hasError = false;

        decipher.on('error', (err) => {
          hasError = true;
          reject(err);
        });

        input.on('error', (err) => {
          hasError = true;
          reject(err);
        });

        output.on('error', (err) => {
          hasError = true;
          reject(err);
        });

        output.on('finish', () => {
          if (!hasError) {
            resolve({
              success: true,
              decryptedPath: outputPath
            });
          }
        });

        input.pipe(decipher).pipe(output);

      } catch (error) {
        reject(error);
      }
    });
  }

  // Encrypt AES key with RSA public key
  static encryptAESKeyWithRSA(aesKey, publicKeyPath) {
    try {
      const publicKey = fs.readFileSync(publicKeyPath, 'utf8');
      const encrypted = crypto.publicEncrypt(
        {
          key: publicKey,
          padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
          oaepHash: 'sha256'
        },
        aesKey
      );
      return encrypted.toString('base64');
    } catch (error) {
      throw new Error(`Enkripsi RSA gagal: ${error.message}`);
    }
  }

  // Decrypt AES key with RSA private key
  static decryptAESKeyWithRSA(encryptedKey, privateKeyPath) {
    try {
      const privateKey = fs.readFileSync(privateKeyPath, 'utf8');
      const decrypted = crypto.privateDecrypt(
        {
          key: privateKey,
          padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
          oaepHash: 'sha256'
        },
        Buffer.from(encryptedKey, 'base64')
      );
      return decrypted;
    } catch (error) {
      throw new Error(`Dekripsi RSA gagal: ${error.message}`);
    }
  }
}

module.exports = CryptoUtils;