const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Import services and middleware
const transcriptionService = require('../lib/services/transcriptionService');
const errorHandler = require('../lib/middleware/errorHandler');

const app = express();

// Middleware
app.use(cors({
  origin: [
    'http://localhost:3000',
    'http://localhost:3001',
    'http://localhost:5000', 
    'https://luminatext.netlify.app',
    /\.vercel\.app$/,
    /\.netlify\.app$/
  ],
  credentials: true
}));

app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true, limit: '25mb' }));

// Configure multer for file uploads
const upload = multer({
  dest: '/tmp',
  limits: {
    fileSize: 25 * 1024 * 1024, // 25MB
  },
  fileFilter: (req, file, cb) => {
    console.log('File upload attempt:', {
      originalname: file.originalname,
      mimetype: file.mimetype,
      fieldname: file.fieldname
    });
    
    const allowedMimes = [
      'audio/mpeg', 'audio/wav', 'audio/wave', 'audio/x-wav', 'audio/mp4', 'audio/aac', 'audio/ogg', 'audio/opus',
      'video/mp4', 'video/avi', 'video/quicktime', 'video/x-msvideo', 'video/x-flv',
      'video/webm', 'video/3gpp', 'application/octet-stream'
    ];
    
    // Also check file extension as fallback
    const allowedExtensions = [
      '.mp3', '.wav', '.m4a', '.aac', '.ogg', '.opus',
      '.mp4', '.avi', '.mov', '.wmv', '.flv', '.webm', '.3gp'
    ];
    
    const fileExtension = path.extname(file.originalname).toLowerCase();
    
    if (allowedMimes.includes(file.mimetype) || allowedExtensions.includes(fileExtension)) {
      cb(null, true);
    } else {
      console.log('File rejected:', file.mimetype, fileExtension);
      cb(new Error('Invalid file type. Please upload audio or video files only.'));
    }
  }
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: 'LuminaText Backend'
  });
});

// Transcription endpoint
app.post('/api/transcribe', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ 
        error: 'No file uploaded',
        detail: 'Please select a file to transcribe'
      });
    }

    console.log('Processing file:', req.file.originalname);
    
    // Process transcription
    const result = await transcriptionService.transcribeAudioVideo(req.file.path);
    
    // Clean up uploaded file
    if (fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    
    res.json(result);
  } catch (error) {
    console.error('Transcription error:', error);
    
    // Clean up file on error
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    
    res.status(500).json({
      error: 'Transcription failed',
      detail: error.message || 'An unexpected error occurred'
    });
  }
});

// Error handling middleware
app.use(errorHandler);

// For Vercel, export the app
module.exports = app;
