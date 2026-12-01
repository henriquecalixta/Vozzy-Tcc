// ============================================
// VOZZY - Rotas de Upload de Imagens
// ============================================
const { Router } = require('express');
const multer = require('multer');
const path = require('path');
const crypto = require('crypto');
const { requireAuth } = require('../middleware/auth');

const router = Router();

// ==================== MULTER CONFIG ====================

const UPLOAD_DIR = path.join(__dirname, '..', '..', 'public', 'uploads');

// Gera nome de arquivo único
function generateFilename(file) {
  const ext = path.extname(file.originalname).toLowerCase();
  const hash = crypto.randomBytes(12).toString('hex');
  return `${hash}${ext}`;
}

// Filtro: só aceita imagens
const fileFilter = (req, file, cb) => {
  const allowed = /\.(jpg|jpeg|png|gif|webp)$/i;
  if (allowed.test(path.extname(file.originalname)) && file.mimetype.startsWith('image/')) {
    cb(null, true);
  } else {
    cb(new Error('Apenas imagens são aceitas (jpg, png, gif, webp).'));
  }
};

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) => {
      cb(null, generateFilename(file));
    },
  }),
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB máximo
  },
});

// ==================== UPLOAD SINGLE ====================

/**
 * POST /api/upload
 * Upload de uma única imagem.
 * Retorna: { url: '/uploads/arquivo.jpg' }
 */
router.post('/', requireAuth, (req, res, next) => {
  upload.single('image')(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({ error: 'Arquivo muito grande. Máximo: 5MB.' });
        }
        return res.status(400).json({ error: 'Erro no upload.' });
      }
      return res.status(400).json({ error: err.message });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'Nenhum arquivo enviado.' });
    }

    const url = `/uploads/${req.file.filename}`;
    res.json({ url });
  });
});

module.exports = router;
