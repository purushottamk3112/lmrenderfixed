const app = require('./api/index.js');

const PORT = process.env.PORT || 3000;

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 LuminaText Backend Server running on http://0.0.0.0:${PORT}`);
  console.log('📡 Health check: http://0.0.0.0:' + PORT + '/api/health');
  console.log('🎯 Transcription endpoint: http://0.0.0.0:' + PORT + '/api/transcribe');
  console.log('🤖 Features: Local Whisper + OpenAI API + Mock fallback');
  console.log('💡 Configure OPENAI_API_KEY for API transcription or USE_LOCAL_WHISPER=false to disable local');
});