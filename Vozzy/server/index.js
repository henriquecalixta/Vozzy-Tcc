// ============================================
// VOZZY - Servidor Principal
// ============================================
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const path = require('path');

// .env já é carregado por server/config/env.js — não duplicar aqui

const env = require('./config/env');
const errorHandler = require('./middleware/errorHandler');

// Rotas
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const reviewRoutes = require('./routes/reviews');
const spotifyRoutes = require('./routes/spotify');
const aiRoutes = require('./routes/ai');
const playlistRoutes = require('./routes/playlists');
const socialRoutes = require('./routes/social');
const uploadRoutes = require('./routes/upload');
const notificationRoutes = require('./routes/notifications');

const app = express();

// ==================== TRUST PROXY ====================
// Necessário para rate-limit e x-forwarded-for funcionarem atrás de proxy
if (env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

// ==================== SEGURANÇA ====================
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "https://unpkg.com"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", "https://cdn.jsdelivr.net"],
        fontSrc: ["'self'", "https://fonts.gstatic.com", "https://cdn.jsdelivr.net"],
        imgSrc: ["'self'", "data:", "https:"],
        connectSrc: ["'self'", "https://api.spotify.com", "https://accounts.spotify.com", "https://api.deezer.com"],
        mediaSrc: ["'self'", "https://open.spotify.com", "https://cdnt-preview.dzcdn.net"],
        frameSrc: ["https://open.spotify.com"],
      },
    },
    crossOriginEmbedderPolicy: false,
  })
);

app.use(
  cors({
    origin: env.CORS_ORIGIN
      ? env.CORS_ORIGIN.split(',').map(s => s.trim())
      : env.NODE_ENV === 'production'
        ? [] // Bloqueia tudo se CORS_ORIGIN não estiver definido em produção
        : ['http://localhost:3000', 'http://127.0.0.1:3000'],
    credentials: true,
  })
);

// Rate limiting na API
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 200,
  message: { error: 'Muitas requisições. Tente novamente mais tarde.' },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api/', apiLimiter);

// Rate limiting mais restritivo para autenticação
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: 'Muitas tentativas de login. Aguarde 15 minutos.' },
});
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);

// ==================== PARSING ====================
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// ==================== ARQUIVOS ESTÁTICOS ====================
app.use(express.static(path.join(__dirname, '..', 'public')));

// Desenvolvimento: evita cache de TUDO (arquivos estáticos + API)
if (env.NODE_ENV !== 'production') {
  app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');
    next();
  });
}

// ==================== ROTAS DA API ====================
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/spotify', spotifyRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/playlists', playlistRoutes);
app.use('/api/social', socialRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/notifications', notificationRoutes);

// ==================== HEALTH CHECK ====================
const spotifyService = require('./services/spotifyService');

app.get('/api/health', (req, res) => {
  const cacheStats = spotifyService.getCacheStats();
  res.json({
    status: 'ok',
    app: 'Vozzy',
    timestamp: new Date().toISOString(),
    cache: {
      data: `${cacheStats.data.valid}/${cacheStats.data.total} entries`,
      trends: `${cacheStats.trends.valid}/${cacheStats.trends.total} entries`,
    },
  });
});

// ==================== SPA FALLBACK ====================
// Rotas que não são da API e não encontram arquivo estático → index.html
app.get('*', (req, res) => {
  if (!req.path.startsWith('/api')) {
    const filePath = path.join(__dirname, '..', 'public', req.path);
    res.sendFile(filePath, (err) => {
      if (err) {
        res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
      }
    });
  }
});

// ==================== ERROR HANDLING ====================
app.use(errorHandler);

// ==================== START ====================
app.listen(env.PORT, () => {
  console.log('');
  console.log('  🎵 ═══════════════════════════════════════');
  console.log(`  🎵  Vozzy Server rodando em porta ${env.PORT}`);
  console.log(`  🎵  URL: http://localhost:${env.PORT}`);
  console.log(`  🎵  Ambiente: ${env.NODE_ENV}`);
  console.log('  🎵 ═══════════════════════════════════════');
  console.log('');
});
