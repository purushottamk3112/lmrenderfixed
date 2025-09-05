const path = require('path');
const fs = require('fs').promises;

/**
 * Validate uploaded file
 * @param {Object} file - Multer file object
 * @returns {Promise<Object>} - Validation result
 */
const validateFile = async (file) => {
  try {
    // Check file existence
    await fs.access(file.path);

    // Check file size
    const stats = await fs.stat(file.path);
    if (stats.size > 25 * 1024 * 1024) { // 25MB
      return {
        isValid: false,
        error: 'File size exceeds 25MB limit'
      };
    }

    // Check file type
    const allowedExtensions = [
      '.mp3', '.wav', '.m4a', '.aac', '.ogg', '.oga', '.opus',
      '.mp4', '.avi', '.mov', '.wmv', '.flv', '.webm', '.3gp'
    ];
    
    const fileExtension = path.extname(file.originalname).toLowerCase();
    if (!allowedExtensions.includes(fileExtension)) {
      return {
        isValid: false,
        error: 'Unsupported file format. Please upload audio or video files only.'
      };
    }

    // Check if file is not empty
    if (stats.size === 0) {
      return {
        isValid: false,
        error: 'File is empty'
      };
    }

    return {
      isValid: true,
      fileSize: stats.size,
      extension: fileExtension
    };
  } catch (error) {
    return {
      isValid: false,
      error: 'Invalid file or file not accessible'
    };
  }
};

/**
 * Format file size to human readable format
 * @param {number} bytes - File size in bytes
 * @returns {string} - Formatted file size
 */
const formatFileSize = (bytes) => {
  if (bytes === 0) return '0 Bytes';

  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

/**
 * Format duration from seconds to readable format
 * @param {number} seconds - Duration in seconds
 * @returns {string} - Formatted duration
 */
const formatDuration = (seconds) => {
  if (!seconds || seconds === 0) return '0:00';
  
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  
  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  } else {
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  }
};

/**
 * Clean up temporary files
 * @param {string} filePath - Path to the file to clean up
 */
const cleanupTempFile = async (filePath) => {
  try {
    await fs.unlink(filePath);
    console.log(`Cleaned up temp file: ${filePath}`);
  } catch (error) {
    console.error(`Error cleaning up temp file ${filePath}:`, error);
  }
};

/**
 * Get supported file types for display
 * @returns {Object} - Supported audio and video formats
 */
const getSupportedFormats = () => {
  return {
    audio: ['MP3', 'WAV', 'M4A', 'AAC', 'OGG', 'OPUS'],
    video: ['MP4', 'AVI', 'MOV', 'WMV', 'FLV', 'WEBM', '3GP'],
    maxSize: '25MB'
  };
};

module.exports = {
  validateFile,
  formatFileSize,
  formatDuration,
  cleanupTempFile,
  getSupportedFormats
};