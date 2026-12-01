// ============================================
// VOZZY - Rotas de Spotify (Proxy)
// ============================================
const { Router } = require('express');
const spotifyController = require('../controllers/spotifyController');
const { requireAuth } = require('../middleware/auth');

const router = Router();

// Busca pública (Client Credentials)
router.get('/search', spotifyController.search);
router.get('/track/:id', spotifyController.getTrack);

// Recomendações
router.get('/recommendations/trends', spotifyController.getTrends);
router.get('/recommendations/discover', spotifyController.getDiscover);

// Recomendação personalizada (requer login + Spotify vinculado)
router.get('/recommendations/for-you', requireAuth, spotifyController.getForYou);

// Preview de áudio via Deezer (Spotify removed preview_url)
router.get('/preview', spotifyController.getPreview);

module.exports = router;
