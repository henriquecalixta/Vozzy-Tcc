// ============================================
// VOZZY - Rotas de Avaliações
// ============================================
const { Router } = require('express');
const reviewController = require('../controllers/reviewController');
const { requireAuth, optionalAuth } = require('../middleware/auth');

const router = Router();

// Feed (deve vir antes de /:id para não conflitar)
router.get('/feed', optionalAuth, reviewController.getFeed);

// CRUD de avaliações
router.post('/', requireAuth, reviewController.createReview);
router.get('/', optionalAuth, reviewController.getReviews);
router.get('/:id', optionalAuth, reviewController.getReviewById);
router.put('/:id', requireAuth, reviewController.updateReview);
router.delete('/:id', requireAuth, reviewController.deleteReview);

module.exports = router;
