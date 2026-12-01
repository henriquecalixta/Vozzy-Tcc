// ============================================
// VOZZY - Rotas de Notificações
// ============================================
const { Router } = require('express');
const notificationController = require('../controllers/notificationController');
const { requireAuth } = require('../middleware/auth');

const router = Router();

router.get('/', requireAuth, notificationController.getNotifications);
router.get('/unread-count', requireAuth, notificationController.getUnreadCount);
router.put('/read', requireAuth, notificationController.markAllRead);
router.put('/:id/read', requireAuth, notificationController.markOneRead);

module.exports = router;
