// server.js
require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const vaultRoutes = require('./src/routes/vaultRoutes');
const cryptoRoutes = require('./src/routes/cryptoRoutes');
const keyRoutes = require('./src/routes/keyRoutes');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Database Connection
const mongoURI = process.env.MONGODB_URI;

mongoose.connect(mongoURI) // Cukup panggil URI saja, tanpa objek opsi kedua
  .then(() => {
    console.log('✅ Connected successfully to MongoDB.');
    // Lanjutkan dengan app.listen...
  })
  .catch(err => {
    console.error('❌ MongoDB Connection Error:', err);
    process.exit(1); 
  });

// Routes
app.use('/vault', vaultRoutes);
app.use('/crypto', cryptoRoutes);
app.use('/keys', keyRoutes);

// Health Check
app.get('/', (req, res) => {
  res.json({ 
    message: '🔐 Secure Document Vault API',
    status: 'running',
    version: '1.0.0'
  });
});

// Error Handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ 
    success: false, 
    message: err.message 
  });
});

app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`📝 API Documentation: http://localhost:${PORT}/`);
});