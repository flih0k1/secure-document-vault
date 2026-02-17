// src/controllers/cryptoController.js
const EncryptionService = require('../services/encryptionService');
const CryptoUtils = require('../utils/crypto');
const File = require('../models/File');
const fs = require('fs');
const path = require('path');

class CryptoController {
  // Encrypt file (standalone endpoint)
  static async encryptHybrid(req, res) {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: 'Tidak ada file yang disediakan'
        });
      }

      const mode = req.body.mode || 'CBC';
      
      if (!['CBC', 'GCM'].includes(mode.toUpperCase())) {
        return res.status(400).json({
          success: false,
          message: 'Mode harus CBC atau GCM'
        });
      }

      // Encrypt file
      const result = await EncryptionService.encryptFileHybrid(req.file.path, mode);

      // Generate hash
      const originalHash = await CryptoUtils.generateFileHash(req.file.path);

      // Clean up temp file
      if (fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }

      res.json({
        success: true,
        message: 'File berhasil dienkripsi',
        encryption: {
          originalName: req.file.originalname,
          encryptedFileName: result.encryptedFileName,
          mode: result.mode,
          originalSize: result.originalSize,
          encryptedSize: result.encryptedSize,
          overhead: result.overhead,
          overheadPercentage: ((result.overhead / result.originalSize) * 100).toFixed(2) + '%',
          encryptionTime: result.encryptionTime,
          throughput: (result.originalSize / (result.encryptionTime / 1000) / 1024 / 1024).toFixed(2) + ' MB/s',
          hash: originalHash,
          iv: result.iv,
          authTag: result.authTag,
          encryptedAESKey: result.encryptedAESKey.substring(0, 50) + '...' // Truncate for display
        }
      });

    } catch (error) {
      console.error('Encryption error:', error);
      res.status(500).json({
        success: false,
        message: 'Enkripsi gagal',
        error: error.message
      });
    }
  }

  // Decrypt file (standalone endpoint)
  static async decryptHybrid(req, res) {
    try {
      const { fileId } = req.body;

      if (!fileId) {
        return res.status(400).json({
          success: false,
          message: 'ID berkas diperlukan'
        });
      }

      const fileDoc = await File.findById(fileId);

      if (!fileDoc) {
        return res.status(404).json({
          success: false,
          message: 'Berkas tidak ditemukan'
        });
      }

      if (fileDoc.encryptionMode === 'NONE') {
        return res.status(400).json({
          success: false,
          message: 'File tidak terenkripsi'
        });
      }

      // Decrypt file
      const result = await EncryptionService.decryptFileHybrid({
        encryptedPath: fileDoc.storagePath,
        encryptedAESKey: fileDoc.encryptedAESKey,
        mode: fileDoc.encryptionMode,
        iv: fileDoc.iv,
        authTag: fileDoc.authTag,
        originalName: fileDoc.originalName
      });

      // Send decrypted file
      res.download(result.decryptedPath, fileDoc.originalName, (err) => {
        // Cleanup
        if (fs.existsSync(result.decryptedPath)) {
          fs.unlinkSync(result.decryptedPath);
        }
        
        if (err) {
          console.error('Download error:', err);
        }
      });

    } catch (error) {
      console.error('Decryption error:', error);
      res.status(500).json({
        success: false,
        message: 'Dekripsi gagal',
        error: error.message
      });
    }
  }

  // Compare encryption modes (CBC vs GCM)
  static async compareModes(req, res) {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: 'Tidak ada file yang disediakan'
        });
      }

      const results = {};

      // Test CBC
      const cbcResult = await EncryptionService.encryptFileHybrid(req.file.path, 'CBC');
      results.CBC = {
        mode: 'AES-256-CBC',
        encryptionTime: cbcResult.encryptionTime,
        overhead: cbcResult.overhead,
        throughput: (cbcResult.originalSize / (cbcResult.encryptionTime / 1000) / 1024 / 1024).toFixed(2) + ' MB/s'
      };

      // Test GCM
      const gcmResult = await EncryptionService.encryptFileHybrid(req.file.path, 'GCM');
      results.GCM = {
        mode: 'AES-256-GCM',
        encryptionTime: gcmResult.encryptionTime,
        overhead: gcmResult.overhead,
        throughput: (gcmResult.originalSize / (gcmResult.encryptionTime / 1000) / 1024 / 1024).toFixed(2) + ' MB/s',
        authenticationTag: 'Included (16 bytes)'
      };

      // Cleanup
      if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
      if (fs.existsSync(cbcResult.encryptedPath)) fs.unlinkSync(cbcResult.encryptedPath);
      if (fs.existsSync(gcmResult.encryptedPath)) fs.unlinkSync(gcmResult.encryptedPath);

      // Analysis
      const faster = cbcResult.encryptionTime < gcmResult.encryptionTime ? 'CBC' : 'GCM';
      const timeDiff = Math.abs(cbcResult.encryptionTime - gcmResult.encryptionTime);
      const percentDiff = ((timeDiff / Math.min(cbcResult.encryptionTime, gcmResult.encryptionTime)) * 100).toFixed(2);

      res.json({
        success: true,
        message: 'Perbandingan mode selesai',
        fileSize: cbcResult.originalSize,
        results: results,
        analysis: {
          fasterMode: faster,
          timeDifference: `${timeDiff}ms (${percentDiff}% difference)`,
          recommendation: 'GCM provides authenticated encryption (better security), CBC is slightly faster',
          securityNote: 'GCM includes authentication tag to detect tampering'
        }
      });

    } catch (error) {
      console.error('Comparison error:', error);
      res.status(500).json({
        success: false,
        message: 'Perbandingan gagal',
        error: error.message
      });
    }
  }

    // Benchmark batch encryption
  static async benchmarkBatch(req, res) {
    try {
      if (!req.files || req.files.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Tidak ada file yang disediakan'
        });
      }

      const mode = req.body.mode || 'CBC';
      const result = await EncryptionService.encryptBatch(req.files, mode);

      // NOTE: totalSize & throughput sekarang sudah dihitung di service,
      // tapi kalau mau tetap eksplisit seperti sebelumnya, boleh saja.
      const totalSize = result.totalSize;
      const totalTime = result.totalTime;
      const avgTimePerFile = result.averageTimePerFile;
      const avgThroughput = parseFloat(result.throughput); // result.throughput adalah string 'xx.xx MB/s'

      // Cleanup temp files
      for (const file of req.files) {
        if (fs.existsSync(file.path)) {
          fs.unlinkSync(file.path);
        }
      }

      res.json({
        success: true,
        message: 'Pengujian kinerja enkripsi batch telah selesai.',
        mode: `AES-256-${mode.toUpperCase()}`,
        summary: {
          totalFiles: result.totalFiles,
          successCount: result.successCount,
          failureCount: result.failureCount,
          totalSize: totalSize,
          totalTime: totalTime,
          averageTimePerFile: avgTimePerFile.toFixed(2) + ' ms',
          throughput: avgThroughput.toFixed(2) + ' MB/s'
        },

        // INI BAGIAN BARU: 3 kategori yang kamu mau
        breakdown: {
          aesEncryption: {
            label: 'AES Encryption',
            totalTimeMs: result.breakdown.aes.totalTime,
            percentage: result.breakdown.aes.percentage
          },
          rsaKeyEncryption: {
            label: 'RSA Key Encryption',
            totalTimeMs: result.breakdown.rsa.totalTime,
            percentage: result.breakdown.rsa.percentage
          },
          otherIoHash: {
            label: 'Other (I/O, Hash, Overhead)',
            totalTimeMs: result.breakdown.other.totalTime,
            percentage: result.breakdown.other.percentage
          }
        },

        files: result.results.map(r => ({
          fileName: r.originalName,
          size: r.originalSize,
          encryptionTime: r.encryptionTime + ' ms',
          throughput: (r.originalSize / (r.encryptionTime / 1000) / 1024 / 1024).toFixed(2) + ' MB/s',
          // opsional: breakdown per file juga bisa ikut dikirim
          timing: r.timing || null
        })),
        errors: result.errors
      });

    } catch (error) {
      console.error('Benchmark error:', error);
      res.status(500).json({
        success: false,
        message: 'Tolak ukur gagal',
        error: error.message
      });
    }
  }

  // Analyze encryption overhead (UPDATED dengan size check)
  static async analyzeOverhead(req, res) {
    try {
      if (!req.files || req.files.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'No files provided'
        });
      }

      const mode = req.body.mode || 'CBC';
      const maxSize = 50 * 1024 * 1024; // 50MB
      const results = [];
      const skipped = [];
      let totalOriginalSize = 0;
      let totalEncryptedSize = 0;

      for (const file of req.files) {
        try {
          // ===== SIZE CHECK =====
          if (file.size > maxSize) {
            skipped.push({
              fileName: file.originalname,
              reason: `File too large (${(file.size / 1024 / 1024).toFixed(2)} MB > 50 MB)`,
              size: file.size
            });
            
            // Cleanup
            if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
            continue;
          }

          const startTime = Date.now();

          // Encrypt file
          const encResult = await EncryptionService.encryptFileHybrid(file.path, mode);

          const overhead = encResult.encryptedSize - encResult.originalSize;
          const overheadPercentage = (overhead / encResult.originalSize * 100).toFixed(3);

          results.push({
            fileName: file.originalname,
            fileType: file.mimetype,
            originalSize: encResult.originalSize,
            encryptedSize: encResult.encryptedSize,
            overhead: overhead,
            overheadPercentage: overheadPercentage + '%',
            mode: mode.toUpperCase()
          });

          totalOriginalSize += encResult.originalSize;
          totalEncryptedSize += encResult.encryptedSize;

          // Cleanup
          if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
          if (fs.existsSync(encResult.encryptedPath)) fs.unlinkSync(encResult.encryptedPath);

        } catch (error) {
          console.error(`Error processing ${file.originalname}:`, error.message);
          skipped.push({
            fileName: file.originalname,
            reason: error.message
          });
          
          // Cleanup on error
          if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
        }
      }

      if (results.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'No files processed. All files were too large or failed.',
          skipped: skipped
        });
      }

      const totalOverhead = totalEncryptedSize - totalOriginalSize;
      const avgOverheadPercentage = (totalOverhead / totalOriginalSize * 100).toFixed(3);

      res.json({
        success: true,
        message: 'Analisis biaya overhead telah selesai.',
        mode: `AES-256-${mode.toUpperCase()}`,
        summary: {
          totalFiles: results.length,
          totalOriginalSize: totalOriginalSize,
          totalEncryptedSize: totalEncryptedSize,
          totalOverhead: totalOverhead,
          averageOverheadPercentage: avgOverheadPercentage + '%',
          overheadPerFile: mode === 'CBC' ? '16 bytes (IV)' : '32 bytes (IV + Auth Tag)'
        },
        files: results,
        skipped: skipped.length > 0 ? skipped : undefined,
        analysis: {
          conclusion: 'Overhead enkripsi AES-256 sangat kecil (< 0.01% untuk file > 1 MB)',
          recommendation: 'Negligible impact on storage requirements',
          note: `${mode} mode overhead: ${mode === 'CBC' ? '16' : '32'} bytes per file`
        }
      });

    } catch (error) {
      console.error('Overhead analysis error:', error);
      res.status(500).json({
        success: false,
        message: 'Overhead analysis failed',
        error: error.message
      });
    }
  }
}

module.exports = CryptoController;