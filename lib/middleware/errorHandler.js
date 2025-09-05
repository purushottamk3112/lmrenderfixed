const multer = require('multer');

const errorHandler = (err, req, res, next) => {
  console.error('Error:', err);

  // Multer errors (file upload)
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        error: 'File size exceeds 25MB limit',
        details: 'Please upload a file smaller than 25MB'
      });
    }
    return res.status(400).json({
      error: 'File upload error',
      details: err.message
    });
  }

  // Custom errors with status codes
  if (err.status) {
    return res.status(err.status).json({
      error: err.message || 'An error occurred',
      details: err.details
    });
  }

  // Default server error
  res.status(500).json({
    error: 'Internal server error',
    details: process.env.NODE_ENV === 'development' ? err.message : 'Something went wrong'
  });
};

module.exports = errorHandler;