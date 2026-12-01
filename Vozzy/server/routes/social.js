// ============================================
// VOZZY - Rotas Sociais (Seguir, Curtir, Comentar)
// ============================================
const { Router } = require('express');
const socialController = require('../controllers/socialController');
const { requireAuth, optionalAuth } = require('../middleware/auth');

const router = Router();

// Seguir / Deixar de seguir
router.post('/follow/:userId', requireAuth, socialController.toggleFollow);
router.get('/followers/:username', optionalAuth, socialController.getFollowers);
router.get('/following/:username', optionalAuth, socialController.getFollowing);

// Curtir / Descrtir
router.post('/like/:reviewId', requireAuth, socialController.toggleLike);

// Comentários
router.post('/comments/:reviewId', requireAuth, socialController.addComment);
router.get('/comments/:reviewId', socialController.getComments);
router.delete('/comments/:commentId', requireAuth, socialController.deleteComment);

module.exports = router;
