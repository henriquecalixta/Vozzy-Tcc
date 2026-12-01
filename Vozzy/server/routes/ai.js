// ============================================
// VOZZY - Rotas de IA (DLMGIA)
// ============================================
const { Router } = require('express');
const aiController = require('../controllers/aiController');

const router = Router();

// Gerar descrição musical
router.post('/description', aiController.generateDescription);

module.exports = router;
