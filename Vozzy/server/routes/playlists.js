// ============================================
// VOZZY - Rotas de Playlists
// ============================================
const { Router } = require('express');
const playlistController = require('../controllers/playlistController');
const { requireAuth, optionalAuth } = require('../middleware/auth');

const router = Router();

// Playlists do usuário logado
router.get('/my', requireAuth, playlistController.getMyPlaylists);

// Playlists públicas de um usuário
router.get('/user/:username', optionalAuth, playlistController.getUserPlaylists);

// CRUD de playlist
router.post('/', requireAuth, playlistController.createPlaylist);
router.get('/:id', optionalAuth, playlistController.getPlaylist);
router.delete('/:id', requireAuth, playlistController.deletePlaylist);

// Faixas da playlist
router.post('/:id/tracks', requireAuth, playlistController.addTrack);
router.delete('/:id/tracks/:trackId', requireAuth, playlistController.removeTrack);

module.exports = router;
