// ============================================
// VOZZY - Rotas de Usuários
// ============================================
const { Router } = require('express');
const userController = require('../controllers/userController');
const { requireAuth, optionalAuth } = require('../middleware/auth');

const router = Router();

// Busca de usuários (deve vir antes de /:username para não conflitar)
router.get('/search', optionalAuth, userController.searchUsers);

// Perfil público (com optionalAuth para verificar se segue)
router.get('/:username', optionalAuth, userController.getProfile);

// Atualizar próprio perfil
router.put('/profile', requireAuth, userController.updateProfile);

module.exports = router;
