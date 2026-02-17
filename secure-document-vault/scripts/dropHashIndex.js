// scripts/dropHashIndex.js
const mongoose = require('mongoose');
require('dotenv').config();

async function dropHashIndex() {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/secure_vault');
    
    console.log('Connected to MongoDB');
    
    const collection = mongoose.connection.collection('files');
    
    // List existing indexes
    const indexes = await collection.indexes();
    console.log('Existing indexes:', indexes);
    
    // Drop hash_1 index
    try {
      await collection.dropIndex('hash_1');
      console.log('✅ Dropped hash_1 index');
    } catch (err) {
      console.log('Index hash_1 tidak ada atau sudah di-drop');
    }
    
    // Verify
    const newIndexes = await collection.indexes();
    console.log('Indexes after drop:', newIndexes);
    
    await mongoose.disconnect();
    console.log('Done!');
  } catch (error) {
    console.error('Error:', error);
  }
}

dropHashIndex();