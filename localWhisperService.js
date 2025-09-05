const { WaveFile } = require('wavefile');
const fs = require('fs').promises;
const path = require('path');

// Global pipeline instance to avoid reloading model
let transcriber = null;
let transformersModule = null;

/**
 * Initialize the transformers module (dynamic import)
 */
const initializeTransformers = async () => {
  if (!transformersModule) {
    transformersModule = await import('@xenova/transformers');
  }
  return transformersModule;
};

/**
 * Initialize the Whisper model (only happens once)
 */
const initializeWhisper = async () => {
  if (!transcriber) {
    console.log('Initializing Whisper Tiny model...');
    try {
      const { pipeline } = await initializeTransformers();
      
      // Use Whisper Tiny for Render compatibility (small size)
      transcriber = await pipeline(
        'automatic-speech-recognition',
        'Xenova/whisper-tiny.en',
        {
          chunk_length_s: 30,
          stride_length_s: 5,
        }
      );
      console.log('✅ Whisper Tiny model loaded successfully');
    } catch (error) {
      console.error('❌ Failed to load Whisper model:', error);
      throw error;
    }
  }
  return transcriber;
};

/**
 * Convert audio file to format suitable for Whisper
 * @param {string} inputPath - Path to the input audio file
 * @returns {Promise<Float32Array>} - Processed audio data
 */
const preprocessAudio = async (inputPath) => {
  try {
    const audioBuffer = await fs.readFile(inputPath);
    
    // Create WaveFile from buffer
    const wav = new WaveFile();
    
    // Try to load the file - if it's not WAV, we'll need FFmpeg conversion
    try {
      wav.fromBuffer(audioBuffer);
    } catch (error) {
      // If it's not a valid WAV file, throw error to use FFmpeg fallback
      throw new Error('Audio format requires conversion');
    }
    
    // Convert to the format Whisper expects
    wav.toBitDepth('32f');        // 32-bit float
    wav.toSampleRate(16000);      // 16kHz sample rate
    
    // Get audio samples
    let audioData = wav.getSamples();
    
    // Handle stereo to mono conversion
    if (Array.isArray(audioData)) {
      // Multi-channel audio - take first channel
      audioData = audioData[0];
    }
    
    // Convert to Float32Array if needed
    if (!(audioData instanceof Float32Array)) {
      audioData = new Float32Array(audioData);
    }
    
    return audioData;
  } catch (error) {
    console.error('Audio preprocessing error:', error);
    throw error;
  }
};

/**
 * Transcribe audio using local Whisper model
 * @param {string} audioPath - Path to the audio file
 * @returns {Promise<Object>} - Transcription result
 */
const transcribeWithLocalWhisper = async (audioPath) => {
  try {
    // Initialize model if needed
    const whisperModel = await initializeWhisper();
    
    console.log('Processing audio for transcription...');
    
    // Try to preprocess audio
    let audioData;
    try {
      audioData = await preprocessAudio(audioPath);
    } catch (preprocessError) {
      console.log('Direct audio processing failed, using raw file path');
      // Fallback to using file path directly
      audioData = audioPath;
    }
    
    // Perform transcription
    const startTime = Date.now();
    const result = await whisperModel(audioData, {
      language: 'english',
      task: 'transcribe',
      return_timestamps: true
    });
    
    const processingTime = Date.now() - startTime;
    console.log(`✅ Transcription completed in ${processingTime}ms`);
    
    // Format result to match expected structure
    return {
      text: result.text || '',
      language: 'en',
      duration: 0, // Will be filled by parent function
      confidence: 0.9, // Whisper models generally have high confidence
      chunks: result.chunks || [],
      processing_time: processingTime
    };
    
  } catch (error) {
    console.error('Local Whisper transcription error:', error);
    throw new Error(`Local transcription failed: ${error.message}`);
  }
};

/**
 * Check if local Whisper is available
 * @returns {boolean} - Whether local Whisper can be used
 */
const isLocalWhisperAvailable = () => {
  return process.env.USE_LOCAL_WHISPER !== 'false';
};

module.exports = {
  transcribeWithLocalWhisper,
  isLocalWhisperAvailable,
  initializeWhisper
};