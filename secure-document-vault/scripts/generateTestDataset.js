// scripts/generateTestDataset.js
const fs = require('fs');
const path = require('path');

const datasetDir = path.join(__dirname, '..', 'test_dataset');
if (!fs.existsSync(datasetDir)) {
  fs.mkdirSync(datasetDir, { recursive: true });
}

console.log('📊 Generating Test Dataset for Secure Document Vault\n');

// 1. TEXT FILES (10 files)
console.log('📄 Creating 10 text files...');
const textDir = path.join(datasetDir, 'text_files');
if (!fs.existsSync(textDir)) fs.mkdirSync(textDir);

for (let i = 1; i <= 10; i++) {
  const content = `Document ${i}
  
Test document for encryption testing.
File ID: DOC-${String(i).padStart(3, '0')}
Generated: ${new Date().toISOString()}

Content:
${'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '.repeat(50)}

--- End of Document ---`;
  
  fs.writeFileSync(path.join(textDir, `document_${i}.txt`), content);
}
console.log('✅ Created 10 text files\n');

// 2. PDF FILES (4 files)
console.log('📑 Creating 4 fake PDF files...');
const pdfDir = path.join(datasetDir, 'pdf_files');
if (!fs.existsSync(pdfDir)) fs.mkdirSync(pdfDir);

const pdfTypes = [
  'Medical_Record_John_Doe',
  'Contract_Agreement_ABC_Corp',
  'Academic_Transcript_Student_12345',
  'Financial_Report_Q4_2024'
];

pdfTypes.forEach((name, i) => {
  const size = 100000 + Math.random() * 200000;
  const buffer = Buffer.alloc(Math.floor(size));
  buffer.write('%PDF-1.4\n', 0);
  buffer.write(`% Fake ${name} for testing\n`, 10);
  for (let j = 100; j < buffer.length - 100; j++) {
    buffer[j] = 65 + Math.floor(Math.random() * 26);
  }
  buffer.write('%%EOF', buffer.length - 10);
  
  fs.writeFileSync(path.join(pdfDir, `${name}.pdf`), buffer);
});
console.log('✅ Created 4 PDF files\n');

// 3. IMAGE FILES (4 files)
console.log('🖼️  Creating 4 fake image files...');
const imgDir = path.join(datasetDir, 'image_files');
if (!fs.existsSync(imgDir)) fs.mkdirSync(imgDir);

for (let i = 1; i <= 4; i++) {
  const size = 200000 + Math.random() * 300000;
  const buffer = Buffer.alloc(Math.floor(size));
  buffer.write('\xFF\xD8\xFF\xE0\x00\x10JFIF', 0);
  for (let j = 20; j < buffer.length; j++) {
    buffer[j] = Math.floor(Math.random() * 256);
  }
  fs.writeFileSync(path.join(imgDir, `image_${i}.jpg`), buffer);
}
console.log('✅ Created 4 image files\n');

// 4. BINARY FILES (3 files)
console.log('📦 Creating 3 binary files...');
const binDir = path.join(datasetDir, 'binary_files');
if (!fs.existsSync(binDir)) fs.mkdirSync(binDir);

// Fake ZIP
const zipContent = Buffer.alloc(50000);
zipContent.write('PK\x03\x04', 0);
fs.writeFileSync(path.join(binDir, 'archive.zip'), zipContent);

// Fake XLSX
const xlsxContent = Buffer.alloc(30000);
xlsxContent.write('PK\x03\x04', 0);
fs.writeFileSync(path.join(binDir, 'spreadsheet.xlsx'), xlsxContent);

// Fake PPTX
const pptxContent = Buffer.alloc(40000);
pptxContent.write('PK\x03\x04', 0);
fs.writeFileSync(path.join(binDir, 'presentation.pptx'), pptxContent);

console.log('✅ Created 3 binary files\n');

// 5. BATCH SCENARIOS
console.log('📊 Creating batch scenario folders...');
const batchDir = path.join(datasetDir, 'batch_scenarios');
if (!fs.existsSync(batchDir)) fs.mkdirSync(batchDir);

// Small Batch (3 files)
const smallDir = path.join(batchDir, 'small_batch_3');
if (!fs.existsSync(smallDir)) fs.mkdirSync(smallDir);
for (let i = 1; i <= 3; i++) {
  fs.writeFileSync(
    path.join(smallDir, `small_${i}.txt`),
    `Small batch file ${i}\n${'Data '.repeat(1000)}`
  );
}

// Medium Batch (5 files)
const mediumDir = path.join(batchDir, 'medium_batch_5');
if (!fs.existsSync(mediumDir)) fs.mkdirSync(mediumDir);
for (let i = 1; i <= 5; i++) {
  fs.writeFileSync(
    path.join(mediumDir, `medium_${i}.txt`),
    `Medium batch file ${i}\n${'Data '.repeat(2000)}`
  );
}

// Large Batch (10 files)
const largeDir = path.join(batchDir, 'large_batch_10');
if (!fs.existsSync(largeDir)) fs.mkdirSync(largeDir);
for (let i = 1; i <= 10; i++) {
  fs.writeFileSync(
    path.join(largeDir, `large_${i}.txt`),
    `Large batch file ${i}\n${'Data '.repeat(3000)}`
  );
}

console.log('✅ Created batch scenarios\n');

// SUMMARY
console.log('═══════════════════════════════════════');
console.log('📋 DATASET GENERATION COMPLETE');
console.log('═══════════════════════════════════════');
console.log(`📄 Text files:    10`);
console.log(`📑 PDF files:     4`);
console.log(`🖼️  Image files:   4`);
console.log(`📦 Binary files:  3`);
console.log(`📊 Batch sets:    3 (3, 5, 10 files)`);
console.log(`📁 Total files:   21+`);
console.log(`📂 Location:      ${datasetDir}`);
console.log('═══════════════════════════════════════\n');
console.log('✅ Ready for testing!');
console.log('Next: Run "npm run dev" and test with Postman\n');