// src/controllers/vaultController.js - VERSI FINAL TERKOREKSI

const File = require('../models/File');
const CryptoUtils = require('../utils/crypto');
const EncryptionService = require('../services/encryptionService');
const fs = require('fs');
const path = require('path');
const archiver = require('archiver');

const vaultDir = process.env.VAULT_DIR || './vault';
if (!fs.existsSync(vaultDir)) {
    fs.mkdirSync(vaultDir, { recursive: true });
}

// Upload single file (UPDATED WITH VERSIONING)
exports.uploadFile = async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ 
            success: false, 
            message: 'Tidak ada file yang diunggah.' 
        });
    }

    const { originalname, mimetype, size, path: tempPath } = req.file;
    const mode = req.body.mode || 'CBC';
    const encrypt = req.body.encrypt !== 'false';

    try {
        // ===== CHECK FOR EXISTING VERSIONS =====
        const existingFiles = await File.find({ originalName: originalname })
            .sort({ version: -1 })
            .limit(1);
        
        let newVersion = 1;
        
        if (existingFiles.length > 0) {
            // File dengan nama sama sudah ada, increment version
            newVersion = existingFiles[0].version + 1;
            console.log(`[INFO] File "${originalname}" already exists. Creating version ${newVersion}`);
        } else {
            console.log(`[INFO] New file "${originalname}". Creating version 1`);
        }
        
        // ===== EXISTING ENCRYPTION LOGIC =====
        let finalPath = tempPath;
        let encryptionData = null;

        const originalHash = await CryptoUtils.generateFileHash(tempPath);

        if (encrypt) {
            console.log(`[DEBUG] Encrypting file with mode: ${mode}`);
            
            const encResult = await EncryptionService.encryptFileHybrid(tempPath, mode);
            
            finalPath = encResult.encryptedPath;
            encryptionData = {
                mode: `AES_${encResult.mode}`,
                iv: encResult.iv,
                authTag: encResult.authTag,
                encryptedAESKey: encResult.encryptedAESKey,
                encryptedSize: encResult.encryptedSize,
                encryptionTime: encResult.encryptionTime
            };

            if (fs.existsSync(tempPath)) {
                fs.unlinkSync(tempPath);
            }
        } else {
            const vaultFileName = `${Date.now()}_${originalname}`;
            const vaultPath = path.join(vaultDir, vaultFileName);
            fs.renameSync(tempPath, vaultPath);
            finalPath = vaultPath;
        }

        // ===== SAVE WITH VERSION =====
        const fileDoc = new File({
            originalName: originalname,
            encryptedName: path.basename(finalPath),
            mimeType: mimetype,
            size: size,
            encryptedSize: encryptionData?.encryptedSize || size,
            hash: originalHash,
            encryptionMode: encrypt ? encryptionData.mode : 'NONE',
            iv: encryptionData?.iv || null,
            authTag: encryptionData?.authTag || null,
            encryptedAESKey: encryptionData?.encryptedAESKey || null,
            storagePath: finalPath,
            version: newVersion,  // ← SET VERSION
            isActive: true
        });

        await fileDoc.save();

        console.log(`[INFO] File uploaded. ID: ${fileDoc._id}, Version: ${newVersion}, Encrypted: ${encrypt}`);

        return res.status(200).json({ 
            success: true, 
            message: `File berhasil diunggah (version ${newVersion})`,
            encrypted: encrypt,
            file: {
                id: fileDoc._id,
                originalName: originalname,
                version: newVersion,  // ← RETURN VERSION
                size: size,
                encryptedSize: encryptionData?.encryptedSize || size,
                hash: originalHash,
                encryptionMode: fileDoc.encryptionMode,
                encryptionTime: encryptionData?.encryptionTime || 0,
                uploadedAt: fileDoc.uploadedAt
            }
        });

    } catch (error) {
        console.error("Error upload:", error);

        if (fs.existsSync(tempPath)) {
            fs.unlinkSync(tempPath);
        }

        res.status(500).json({ 
            success: false, 
            message: 'Gagal upload file', 
            error: error.message 
        });
    }
};

// Upload batch (UPDATED dengan performance analysis)
exports.uploadBatch = async (req, res) => {
    if (!req.files || req.files.length === 0) {
        return res.status(400).json({ 
            success: false, 
            message: 'Tidak ada file yang diunggah.' 
        });
    }

    const mode = req.body.mode || 'CBC';
    const encrypt = req.body.encrypt !== 'false';
    const uploadedFiles = [];
    const errors = [];
    const startTime = Date.now();
    
    // Determine batch size category
    const fileCount = req.files.length;
    let batchCategory = 'Unknown';
    if (fileCount <= 3) batchCategory = 'Small';
    else if (fileCount <= 5) batchCategory = 'Medium';
    else if (fileCount >= 10) batchCategory = 'Large';
    else batchCategory = 'Custom';

    console.log(`[INFO] Batch upload started: ${fileCount} files (${batchCategory} batch), mode: ${mode}, encrypt: ${encrypt}`);

    let totalOriginalSize = 0;
    let totalEncryptedSize = 0;
    let totalEncryptionTime = 0;

    for (const file of req.files) {
        try {
            const fileStartTime = Date.now();
            console.log(`[DEBUG] Processing file: ${file.originalname}`);
            
            let finalPath = file.path;
            let encryptionData = null;

            // 1. Generate hash
            const originalHash = await CryptoUtils.generateFileHash(file.path);

            // 2. Encrypt if requested
            if (encrypt) {
                const encResult = await EncryptionService.encryptFileHybrid(file.path, mode);
                
                finalPath = encResult.encryptedPath;
                encryptionData = {
                    mode: `AES_${encResult.mode}`,
                    iv: encResult.iv,
                    authTag: encResult.authTag,
                    encryptedAESKey: encResult.encryptedAESKey,
                    encryptedSize: encResult.encryptedSize,
                    encryptionTime: encResult.encryptionTime
                };

                totalEncryptionTime += encResult.encryptionTime;

                // Delete temp file
                if (fs.existsSync(file.path)) {
                    fs.unlinkSync(file.path);
                }
            } else {
                // No encryption, move to vault
                const vaultFileName = `${Date.now()}_${file.originalname}`;
                const vaultPath = path.join(vaultDir, vaultFileName);
                fs.renameSync(file.path, vaultPath);
                finalPath = vaultPath;
            }

            // 3. Check for existing versions
            const existingFiles = await File.find({ originalName: file.originalname })
                .sort({ version: -1 })
                .limit(1);
            
            const newVersion = existingFiles.length > 0 ? existingFiles[0].version + 1 : 1;

            // 4. Save to database
            const fileDoc = new File({
                originalName: file.originalname,
                encryptedName: path.basename(finalPath),
                mimeType: file.mimetype,
                size: file.size,
                encryptedSize: encryptionData?.encryptedSize || file.size,
                hash: originalHash,
                encryptionMode: encrypt ? encryptionData.mode : 'NONE',
                iv: encryptionData?.iv || null,
                authTag: encryptionData?.authTag || null,
                encryptedAESKey: encryptionData?.encryptedAESKey || null,
                storagePath: finalPath,
                version: newVersion,
                isActive: true
            });

            await fileDoc.save();

            const fileProcessTime = Date.now() - fileStartTime;
            
            // Calculate sizes
            totalOriginalSize += file.size;
            totalEncryptedSize += encryptionData?.encryptedSize || file.size;
            
            uploadedFiles.push({
                id: fileDoc._id,
                originalName: file.originalname,
                version: newVersion,
                size: file.size,
                encryptedSize: encryptionData?.encryptedSize || file.size,
                overhead: (encryptionData?.encryptedSize || file.size) - file.size,
                encrypted: encrypt,
                encryptionMode: fileDoc.encryptionMode,
                encryptionTime: encryptionData?.encryptionTime || 0,
                totalProcessTime: fileProcessTime
            });
            
            console.log(`[SUCCESS] File saved: ${file.originalname} (${fileProcessTime} ms)`);

        } catch (error) {
            console.error(`[ERROR] Failed to process ${file.originalname}:`, error.message);
            
            errors.push({
                file: file.originalname,
                error: error.message
            });
            
            // Cleanup temp file if error
            if (fs.existsSync(file.path)) {
                fs.unlinkSync(file.path);
            }
        }
    }

    const totalTime = Date.now() - startTime;
    const avgTimePerFile = uploadedFiles.length > 0 ? (totalTime / uploadedFiles.length) : 0;
    const totalOverhead = totalEncryptedSize - totalOriginalSize;
    const avgOverheadPercentage = totalOriginalSize > 0 ? (totalOverhead / totalOriginalSize * 100) : 0;

    // Calculate throughput (bytes per second)
    const throughputBytesPerSec = totalOriginalSize / (totalTime / 1000);
    const throughputMBPerSec = throughputBytesPerSec / (1024 * 1024);

    console.log(`[INFO] Batch upload complete. Success: ${uploadedFiles.length}, Failed: ${errors.length}`);

    // Return response with detailed analytics
    if (uploadedFiles.length === 0 && errors.length > 0) {
        return res.status(500).json({
            success: false,
            message: 'Semua file gagal diupload',
            errors: errors,
            totalTime: `${totalTime} ms`
        });
    }

    res.status(200).json({ 
        success: true, 
        message: `${uploadedFiles.length} file berhasil diunggah`,
        batchInfo: {
            category: batchCategory,
            totalFiles: uploadedFiles.length,
            failedFiles: errors.length,
            encrypted: encrypt,
            mode: encrypt ? `AES_${mode.toUpperCase()}` : 'NONE'
        },
        performance: {
            totalTime: `${totalTime} ms`,
            averageTimePerFile: `${avgTimePerFile.toFixed(2)} ms`,
            totalEncryptionTime: `${totalEncryptionTime} ms`,
            throughput: `${throughputMBPerSec.toFixed(2)} MB/s`,
            filesPerSecond: (uploadedFiles.length / (totalTime / 1000)).toFixed(2)
        },
        sizeAnalysis: {
            totalOriginalSize: `${(totalOriginalSize / 1024).toFixed(2)} KB`,
            totalEncryptedSize: `${(totalEncryptedSize / 1024).toFixed(2)} KB`,
            totalOverhead: `${totalOverhead} bytes`,
            averageOverhead: `${avgOverheadPercentage.toFixed(3)}%`,
            overheadPerFile: mode === 'CBC' ? '16 bytes (IV)' : '32 bytes (IV + Auth Tag)'
        },
        files: uploadedFiles.map(f => ({
            id: f.id,
            originalName: f.originalName,
            version: f.version,
            size: `${(f.size / 1024).toFixed(2)} KB`,
            encryptedSize: `${(f.encryptedSize / 1024).toFixed(2)} KB`,
            overhead: `${f.overhead} bytes`,
            encryptionTime: `${f.encryptionTime} ms`,
            totalProcessTime: `${f.totalProcessTime} ms`,
            encryptionMode: f.encryptionMode
        })),
        errors: errors.length > 0 ? errors : undefined
    });
};

// Download single file
exports.downloadFile = async (req, res) => {
    const fileId = req.params.id;
    let decryptedPath = null; // Variabel untuk cleanup file dekripsi

    try {
        const fileDoc = await File.findById(fileId);

        if (!fileDoc) {
            return res.status(404).json({ success: false, message: 'File tidak ditemukan.' });
        }

        if (!fs.existsSync(fileDoc.storagePath)) {
            return res.status(404).json({ success: false, message: 'File tidak ditemukan di storage' });
        }

        // 1. Jika terenkripsi, decrypt dulu
        if (fileDoc.encryptionMode !== 'NONE') {
            const decResult = await EncryptionService.decryptFileHybrid({
                encryptedPath: fileDoc.storagePath,
                encryptedAESKey: fileDoc.encryptedAESKey,
                mode: fileDoc.encryptionMode,
                iv: fileDoc.iv,
                authTag: fileDoc.authTag,
                originalName: fileDoc.originalName
            });
            decryptedPath = decResult.decryptedPath;
        } else {
            decryptedPath = fileDoc.storagePath;
        }

        // 2. Send file
        res.download(decryptedPath, fileDoc.originalName, (err) => {
            // 3. Hapus file temp *hanya jika* hasil dekripsi (berada di vault/temp)
            if (fileDoc.encryptionMode !== 'NONE' && decryptedPath && fs.existsSync(decryptedPath)) {
                fs.unlinkSync(decryptedPath);
            }
            if (err) console.error('Download error:', err);
        });

    } catch (error) {
        console.error("Error download:", error);
        
        // Cleanup jika error terjadi sebelum res.download
        if (decryptedPath && fs.existsSync(decryptedPath) && fileDoc.encryptionMode !== 'NONE') {
             fs.unlinkSync(decryptedPath);
        }
        
        res.status(500).json({ 
            success: false, 
            message: 'Gagal download file', 
            error: error.message 
        });
    }
};

// List all files (UPDATED - show only active versions)
exports.listFiles = async (req, res) => {
    try {
        const showAll = req.query.all === 'true'; // ?all=true untuk show semua

        let query = {};
        if (req.query.onlyActive === 'true') {
            query = { isActive: true };  // Default: only active versions
        }

        const files = await File.find(query)
            .sort({ uploadedAt: -1 });

        res.json({
            success: true,
            count: files.length,
            showingAll: showAll,
            files: files.map(file => ({
                id: file._id,  // atau file._id.toString()
                originalName: file.originalName,
                encryptedName: file.encryptedName,
                uploadedAt: file.uploadedAt,
                encryptedAESKey: file.encryptedAESKey,
                iv: file.iv,
                authTag: file.authTag,
                version: file.version,
                isActive: file.isActive,
                mimeType: file.mimeType,
                size: file.size,
                encryptedSize: file.encryptedSize,
                hash: file.hash,
                encryptionMode: file.encryptionMode,
                storagePath: file.storagePath,
            }))
        });

    } catch (error) {
        console.error('List error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Gagal list files', 
            error: error.message 
        });
    }
};

// Delete file
exports.deleteFile = async (req, res) => {
    const fileId = req.params.id;
    let storagePath = null;

    try {
        const fileDoc = await File.findById(fileId);

        if (!fileDoc) {
            return res.status(404).json({ success: false, message: 'File tidak ditemukan' });
        }
        
        storagePath = fileDoc.storagePath;

        // Secure wipe: overwrite dengan random data
        if (fs.existsSync(storagePath)) {
            const fileSize = fs.statSync(storagePath).size;
            // Overwrite file dengan data acak
            const randomData = require('crypto').randomBytes(fileSize);
            fs.writeFileSync(storagePath, randomData); 
            // Hapus file
            fs.unlinkSync(storagePath);
            console.log(`[INFO] File fisik dihapus securely.`);
        }

        await File.findByIdAndDelete(fileId);

        console.log(`[INFO] File deleted: ${fileId}`);
        res.json({ success: true, message: 'File berhasil dihapus dengan aman' });

    } catch (error) {
        console.error('Delete error:', error);
        // Jika error terjadi, pastikan file fisik terhapus jika memungkinkan
        if (storagePath && fs.existsSync(storagePath)) {
             fs.unlinkSync(storagePath);
        }
        res.status(500).json({ success: false, message: 'Gagal delete file', error: error.message });
    }
};

// Download batch (Koreksi Logika Cleanup Asynchronous)
exports.downloadBatchInfo = async (req, res) => {
    const { fileIds } = req.body;

    if (!fileIds || !Array.isArray(fileIds) || fileIds.length === 0) {
        return res.status(400).json({ success: false, message: 'Array fileIds diperlukan' });
    }

    // Array untuk melacak path file sementara hasil dekripsi
    const tempDecryptedFiles = [];

    try {
        const files = await File.find({ _id: { $in: fileIds } });

        if (files.length === 0) {
            return res.status(404).json({ success: false, message: 'Tidak ada file ditemukan' });
        }

        const archive = archiver('zip', { zlib: { level: 9 } });
        const zipName = `batch_${Date.now()}.zip`;

        res.attachment(zipName);
        archive.pipe(res);

        // Promise all untuk memastikan semua file diproses berurutan/paralel
        await Promise.all(files.map(async (fileDoc) => {
            let pathToAdd;

            if (fileDoc.encryptionMode !== 'NONE') {
                const decResult = await EncryptionService.decryptFileHybrid({
                    encryptedPath: fileDoc.storagePath,
                    encryptedAESKey: fileDoc.encryptedAESKey,
                    mode: fileDoc.encryptionMode,
                    iv: fileDoc.iv,
                    authTag: fileDoc.authTag,
                    originalName: fileDoc.originalName
                });
                pathToAdd = decResult.decryptedPath;
                tempDecryptedFiles.push(pathToAdd); // CATAT untuk cleanup
            } else {
                pathToAdd = fileDoc.storagePath;
            }

            // Tambahkan file ke archive. (Synchronous operation)
            archive.file(pathToAdd, { name: fileDoc.originalName });
        }));

        // --- Perbaikan Cleanup Asynchronous ---
        archive.on('error', (err) => {
            console.error('Archiver Error:', err);
            // Lakukan cleanup jika ada error di tengah jalan
            tempDecryptedFiles.forEach(tempPath => {
                if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
            });
            if (!res.headersSent) {
                res.status(500).send({ success: false, message: 'Gagal membuat ZIP batch', error: err.message });
            }
        });
        
        archive.on('end', () => {
             // Cleanup file dekripsi setelah archive selesai dikirim
             tempDecryptedFiles.forEach(tempPath => {
                if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
             });
             console.log(`[CLEANUP] ${tempDecryptedFiles.length} file dekripsi batch sementara dihapus.`);
        });
        
        archive.finalize();

    } catch (error) {
        console.error('Batch download error:', error);
        
        // Cleanup jika error terjadi sebelum archiver dimulai (e.g., DB error, Decrypt error)
        tempDecryptedFiles.forEach(tempPath => {
            if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
        });
        
        if (!res.headersSent) {
             res.status(500).json({ success: false, message: 'Gagal batch download', error: error.message });
        }
    }
};

// Download batch via GET (alternative dengan query params)
exports.downloadBatchGET = async (req, res) => {
    try {
        // Get IDs from query: ?ids=ID1,ID2,ID3
        const idsString = req.query.ids;
        
        if (!idsString) {
            return res.status(400).json({
                success: false,
                message: 'Query parameter "ids" required. Example: ?ids=ID1,ID2,ID3'
            });
        }

        // Parse comma-separated IDs
        const fileIds = idsString.split(',').map(id => id.trim());

        if (fileIds.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'No file IDs provided'
            });
        }

        // Limit batch size
        if (fileIds.length > 10) {
            return res.status(400).json({
                success: false,
                message: 'Maximum 10 files per batch'
            });
        }

        // Reuse existing batch download logic
        const files = await File.find({ _id: { $in: fileIds } });

        if (files.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'No files found'
            });
        }

        // Same ZIP logic as POST version
        const archiver = require('archiver');
        const archive = archiver('zip', { zlib: { level: 9 } });
        const zipName = `batch_${Date.now()}.zip`;

        res.attachment(zipName);
        archive.pipe(res);

        for (const fileDoc of files) {
            if (fileDoc.encryptionMode !== 'NONE') {
                const EncryptionService = require('../services/encryptionService');
                const decResult = await EncryptionService.decryptFileHybrid({
                    encryptedPath: fileDoc.storagePath,
                    encryptedAESKey: fileDoc.encryptedAESKey,
                    mode: fileDoc.encryptionMode,
                    iv: fileDoc.iv,
                    authTag: fileDoc.authTag,
                    originalName: fileDoc.originalName
                });

                archive.file(decResult.decryptedPath, { name: fileDoc.originalName });

                archive.on('end', () => {
                    if (fs.existsSync(decResult.decryptedPath)) {
                        fs.unlinkSync(decResult.decryptedPath);
                    }
                });
            } else {
                archive.file(fileDoc.storagePath, { name: fileDoc.originalName });
            }
        }

        archive.finalize();

    } catch (error) {
        console.error('Batch download (GET) error:', error);
        res.status(500).json({
            success: false,
            message: 'Batch download failed',
            error: error.message
        });
    }
};

// Verify file integrity
exports.verifyIntegrity = async (req, res) => {
    const fileId = req.params.id;

    try {
        const fileDoc = await File.findById(fileId);

        if (!fileDoc) {
            return res.status(404).json({
                success: false,
                message: 'File tidak ditemukan'
            });
        }

        // Verify hash
        const currentHash = await CryptoUtils.generateFileHash(fileDoc.storagePath);
        
        res.json({
            success: true,
            fileId: fileDoc._id,
            originalName: fileDoc.originalName,
            storedHash: fileDoc.hash,
            currentHash: currentHash,
            isValid: currentHash === fileDoc.hash,
            message: currentHash === fileDoc.hash ? 'Integritas berkas terverifikasi' : 'Berkas mungkin rusak'
        });

    } catch (error) {
        console.error('Verification error:', error);
        res.status(500).json({
            success: false,
            message: 'Verifikasi gagal',
            error: error.message
        });
    }
};

// List all versions of a file
exports.listVersions = async (req, res) => {
    try {
        const { file_id, filename } = req.query;

        if (!file_id && !filename) {
            return res.status(400).json({
                success: false,
                message: 'Parameter "file_id" atau "filename" diperlukan'
            });
        }

        let query = {};
        
        if (file_id) {
            // Find by specific file ID
            const file = await File.findById(file_id);
            if (!file) {
                return res.status(404).json({
                    success: false,
                    message: 'File tidak ditemukan'
                });
            }
            query = { originalName: file.originalName };
        } else {
            // Find by filename
            query = { originalName: filename };
        }

        // Get all versions sorted by version DESC
        const versions = await File.find(query)
            .sort({ version: -1 });

        if (versions.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'File tidak ditemukan'
            });
        }

        res.json({
            success: true,
            filename: versions[0].originalName,
            totalVersions: versions.length,
            versions: versions.map(v => ({
                id: v._id,  // atau _id: v._id
                version: v.version,
                isActive: v.isActive,
                size: v.size,
                encryptedSize: v.encryptedSize,
                hash: v.hash,
                encryptionMode: v.encryptionMode,
                uploadedAt: v.uploadedAt,
                mimeType: v.mimeType,
                originalName: v.originalName,
                encryptedName: v.encryptedName,
                iv: v.iv,
                authTag: v.authTag,
                encryptedAESKey: v.encryptedAESKey,
                storagePath: v.storagePath,
            }))
        });

    } catch (error) {
        console.error('List versions error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to list versions',
            error: error.message
        });
    }
};

// Restore a specific version (2 strategies)
exports.restoreVersion = async (req, res) => {
    try {
        const { file_id, strategy } = req.body;
        // strategy: 'copy' (buat version baru) atau 'replace' (set as active)

        if (!file_id) {
            return res.status(400).json({
                success: false,
                message: 'file_id diperlukan'
            });
        }

        if (!strategy || !['copy', 'replace'].includes(strategy)) {
            return res.status(400).json({
                success: false,
                message: 'strategy harus "copy" atau "replace"'
            });
        }

        // Find the version to restore
        const versionToRestore = await File.findById(file_id);

        if (!versionToRestore) {
            return res.status(404).json({
                success: false,
                message: 'Version tidak ditemukan'
            });
        }

        if (strategy === 'replace') {
            // ===== STRATEGY 1: REPLACE (Set as active) =====
            
            // Deactivate all versions
            await File.updateMany(
                { originalName: versionToRestore.originalName },
                { isActive: false }
            );

            // Activate selected version
            versionToRestore.isActive = true;
            await versionToRestore.save();

            console.log(`[INFO] Version ${versionToRestore.version} set as active for "${versionToRestore.originalName}"`);

            return res.json({
                success: true,
                message: `Version ${versionToRestore.version} is now active`,
                strategy: 'replace',
                file: {
                    id: versionToRestore._id,
                    originalName: versionToRestore.originalName,
                    version: versionToRestore.version,
                    isActive: true
                }
            });

        } else {
            // ===== STRATEGY 2: COPY (Create new version) =====
            
            // Find highest version
            const latestVersion = await File.findOne({ 
                originalName: versionToRestore.originalName 
            })
            .sort({ version: -1 })
            .limit(1);

            const newVersion = latestVersion.version + 1;

            // Copy encrypted file
            const newFileName = `enc_${Date.now()}_${versionToRestore.originalName}`;
            const newPath = path.join(vaultDir, newFileName);
            
            fs.copyFileSync(versionToRestore.storagePath, newPath);

            // Create new document
            const newFileDoc = new File({
                originalName: versionToRestore.originalName,
                encryptedName: newFileName,
                mimeType: versionToRestore.mimeType,
                size: versionToRestore.size,
                encryptedSize: versionToRestore.encryptedSize,
                hash: versionToRestore.hash,
                encryptionMode: versionToRestore.encryptionMode,
                iv: versionToRestore.iv,
                authTag: versionToRestore.authTag,
                encryptedAESKey: versionToRestore.encryptedAESKey,
                storagePath: newPath,
                version: newVersion,
                isActive: true
            });

            await newFileDoc.save();

            // Deactivate other versions
            await File.updateMany(
                { 
                    originalName: versionToRestore.originalName,
                    _id: { $ne: newFileDoc._id }
                },
                { isActive: false }
            );

            console.log(`[INFO] Version ${versionToRestore.version} restored as new version ${newVersion}`);

            return res.json({
                success: true,
                message: `Version ${versionToRestore.version} restored as version ${newVersion}`,
                strategy: 'copy',
                file: {
                    id: newFileDoc._id,
                    originalName: newFileDoc.originalName,
                    version: newVersion,
                    restoredFrom: versionToRestore.version,
                    isActive: true
                }
            });
        }

    } catch (error) {
        console.error('Restore version error:', error);
        res.status(500).json({
            success: false,
            message: 'Gagal memulihkan versi',
            error: error.message
        });
    }
};