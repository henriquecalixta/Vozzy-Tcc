// ============================================
// VOZZY - Configuração de Variáveis de Ambiente
// ============================================
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

const env = {
  PORT: parseInt(process.env.PORT, 10) || 3000,
  NODE_ENV: process.env.NODE_ENV || 'development',
  JWT_SECRET: process.env.JWT_SECRET,
  DATABASE_URL: process.env.DATABASE_URL,

  // Spotify
  SPOTIFY_CLIENT_ID: process.env.SPOTIFY_CLIENT_ID,
  SPOTIFY_CLIENT_SECRET: process.env.SPOTIFY_CLIENT_SECRET,
  SPOTIFY_REDIRECT_URI: process.env.SPOTIFY_REDIRECT_URI,

  // CORS
  CORS_ORIGIN: process.env.CORS_ORIGIN,

  // IA
  AI_PROVIDER: process.env.AI_PROVIDER || 'groq',
  GROQ_API_KEY: process.env.GROQ_API_KEY,
};

// Validação de variáveis obrigatórias
const required = ['JWT_SECRET', 'SPOTIFY_CLIENT_ID', 'SPOTIFY_CLIENT_SECRET', 'SPOTIFY_REDIRECT_URI', 'GROQ_API_KEY'];
const missing = required.filter((key) => !env[key] || String(env[key]).includes('sua_chave') || String(env[key]).includes('trocar'));

if (missing.length > 0 && env.NODE_ENV === 'production') {
  console.error(`❌ Variáveis obrigatórias faltando: ${missing.join(', ')}`);
  process.exit(1);
}

// Em desenvolvimento, avisa se JWT_SECRET não está definido
if (!env.JWT_SECRET && env.NODE_ENV !== 'production') {
  console.warn('⚠️  JWT_SECRET não definido. Use variável de ambiente em produção!');
}

module.exports = env;
