// ============================================
// VOZZY - Rotas de Autenticação
// ============================================
const { Router } = require('express');
const authController = require('../controllers/authController');
const { requireAuth } = require('../middleware/auth');

const router = Router();

// Cadastro e Login
router.post('/register', authController.register);
router.post('/login', authController.login);
router.post('/logout', authController.logout);

// Perfil do usuário logado
router.get('/me', requireAuth, authController.me);

// Spotify OAuth
router.get('/spotify', authController.spotifyAuth);
router.get('/spotify/callback', authController.spotifyCallback);
router.post('/spotify/link', requireAuth, authController.linkSpotify);
router.post('/spotify/unlink', requireAuth, authController.unlinkSpotify);

module.exports = router;
