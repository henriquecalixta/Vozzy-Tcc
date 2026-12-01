// ============================================
// VOZZY - Controller de IA (Groq)
// ============================================
const aiService = require('../services/aiService');

/**
 * POST /api/ai/description
 * Gera uma descrição musical + gêneros via IA (Groq).
 * Retorna: { description, genres }
 */
async function generateDescription(req, res, next) {
  try {
    const { trackTitle, trackArtist, trackAlbum } = req.body;

    if (!trackTitle || !trackArtist) {
      return res.status(400).json({
        error: 'trackTitle e trackArtist são obrigatórios.',
      });
    }

    const result = await aiService.generateMusicDescription(
      trackTitle,
      trackArtist,
      trackAlbum
    );

    res.json({
      description: result.descricao,
      genres: result.generos,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { generateDescription };
