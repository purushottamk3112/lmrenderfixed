const ffmpeg = require('fluent-ffmpeg');
const ffmpegPath = require('ffmpeg-static');
const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs').promises;
const path = require('path');
const localWhisper = require('./localWhisperService');

// Set ffmpeg path
ffmpeg.setFfmpegPath(ffmpegPath);

/**
 * Extract audio from video files and convert to format suitable for transcription
 * @param {string} inputPath - Path to the input file
 * @returns {Promise<string>} - Path to the extracted/converted audio file
 */
const extractAudio = (inputPath) => {
  return new Promise((resolve, reject) => {
    const outputPath = `${inputPath}_audio.wav`;
    
    ffmpeg(inputPath)
      .output(outputPath)
      .audioCodec('pcm_s16le')
      .audioChannels(1)
      .audioFrequency(16000)
      .noVideo()
      .on('end', () => {
        console.log('Audio extraction completed');
        resolve(outputPath);
      })
      .on('error', (error) => {
        console.error('Audio extraction error:', error);
        reject(error);
      })
      .run();
  });
};

/**
 * Get file duration using ffmpeg
 * @param {string} filePath - Path to the media file
 * @returns {Promise<number>} - Duration in seconds
 */
const getFileDuration = (filePath) => {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(filePath, (err, metadata) => {
      if (err) {
        console.error('Error getting file duration:', err);
        resolve(0); // Return 0 if we can't get duration
        return;
      }
      
      const duration = metadata.format.duration || 0;
      resolve(Math.round(duration));
    });
  });
};

/**
 * Transcribe audio using OpenAI Whisper API
 * @param {string} audioPath - Path to the audio file
 * @returns {Promise<Object>} - Transcription result
 */
const transcribeWithWhisper = async (audioPath) => {
  const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
  
  if (!OPENAI_API_KEY) {
    throw new Error('OpenAI API key not configured');
  }

  try {
    const audioBuffer = await fs.readFile(audioPath);
    const formData = new FormData();
    
    formData.append('file', audioBuffer, {
      filename: 'audio.wav',
      contentType: 'audio/wav',
    });
    formData.append('model', 'whisper-1');
    formData.append('language', 'en'); // Can be made configurable
    formData.append('response_format', 'verbose_json');

    const response = await axios.post(
      'https://api.openai.com/v1/audio/transcriptions',
      formData,
      {
        headers: {
          'Authorization': `Bearer ${OPENAI_API_KEY}`,
          ...formData.getHeaders(),
        },
        maxContentLength: 25 * 1024 * 1024, // 25MB
        timeout: 300000, // 5 minutes
      }
    );

    return {
      text: response.data.text || '',
      language: response.data.language || 'en',
      duration: response.data.duration || 0,
      confidence: 0.95, // Whisper doesn't provide confidence scores
    };
  } catch (error) {
    console.error('Whisper API error:', error.response?.data || error.message);
    
    if (error.response?.status === 401) {
      throw new Error('Invalid OpenAI API key');
    } else if (error.response?.status === 413) {
      throw new Error('File too large for transcription service');
    } else if (error.response?.data?.error) {
      throw new Error(error.response.data.error.message || 'Transcription service error');
    }
    
    throw new Error('Failed to transcribe audio');
  }
};

/**
 * Fallback transcription service (mock for demo purposes)
 * @param {string} audioPath - Path to the audio file
 * @returns {Promise<Object>} - Mock transcription result
 */
const mockTranscribe = async (audioPath) => {
  // Simulate processing time
  await new Promise(resolve => setTimeout(resolve, 2000));
  
  return {
    text: "This is a demo transcription. To get actual transcriptions, please configure your OpenAI API key in the environment variables.",
    language: 'en',
    duration: 0,
    confidence: 0.8,
  };
};

/**
 * Main transcription function
 * @param {string} filePath - Path to the audio/video file
 * @returns {Promise<Object>} - Transcription result with text, duration, etc.
 */
const transcribeAudioVideo = async (filePath) => {
  let audioPath = filePath;
  let shouldCleanupAudio = false;

  try {
    // Get file duration
    const durationSeconds = await getFileDuration(filePath);
    const formattedDuration = formatDuration(durationSeconds);

    // Check if it's a video file that needs audio extraction
    const fileExtension = path.extname(filePath).toLowerCase();
    const videoExtensions = ['.mp4', '.avi', '.mov', '.wmv', '.flv', '.webm', '.3gp'];
    
    if (videoExtensions.includes(fileExtension)) {
      console.log('Video file detected, extracting audio...');
      audioPath = await extractAudio(filePath);
      shouldCleanupAudio = true;
    }

    // Transcription priority: Local Whisper > OpenAI API > Mock
    let transcriptionResult;
    
    if (localWhisper.isLocalWhisperAvailable()) {
      try {
        console.log('Using Local Whisper for transcription');
        transcriptionResult = await localWhisper.transcribeWithLocalWhisper(audioPath);
      } catch (localError) {
        console.warn('Local Whisper failed, falling back to OpenAI API:', localError.message);
        
        if (process.env.OPENAI_API_KEY) {
          console.log('Using OpenAI Whisper for transcription');
          transcriptionResult = await transcribeWithWhisper(audioPath);
        } else {
          console.log('No API key found, using demo transcription');
          transcriptionResult = await mockTranscribe(audioPath);
        }
      }
    } else if (process.env.OPENAI_API_KEY) {
      console.log('Using OpenAI Whisper for transcription');
      transcriptionResult = await transcribeWithWhisper(audioPath);
    } else {
      console.log('No transcription service available, using demo transcription');
      transcriptionResult = await mockTranscribe(audioPath);
    }

    // Clean up extracted audio if needed
    if (shouldCleanupAudio && audioPath !== filePath) {
      try {
        await fs.unlink(audioPath);
      } catch (cleanupError) {
        console.error('Error cleaning up extracted audio:', cleanupError);
      }
    }

    return {
      ...transcriptionResult,
      duration: formattedDuration,
    };

  } catch (error) {
    // Clean up extracted audio if needed
    if (shouldCleanupAudio && audioPath !== filePath) {
      try {
        await fs.unlink(audioPath);
      } catch (cleanupError) {
        console.error('Error cleaning up extracted audio:', cleanupError);
      }
    }

    throw error;
  }
};

/**
 * Format duration from seconds to readable format
 * @param {number} seconds - Duration in seconds
 * @returns {string} - Formatted duration (e.g., "2:30" or "1:05:30")
 */
const formatDuration = (seconds) => {
  if (!seconds || seconds === 0) return '0:00';
  
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  
  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  } else {
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  }
};

module.exports = {
  transcribeAudioVideo,
  getFileDuration,
  formatDuration
};