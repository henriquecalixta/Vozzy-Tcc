// ============================================
// VOZZY - Controller de Avaliações
// ============================================
const prisma = require('../config/database');

/**
 * GET /api/reviews
 * Lista avaliações (feed) com paginação.
 */
async function getAll(req, res, next) {
  try {
    const { userId, trackTitle, limit: limitParam, cursor } = req.query;
    const limit = Math.min(parseInt(limitParam, 10) || 20, 50);

    const where = {};
    if (userId) where.userId = userId;
    if (trackTitle) where.trackTitle = { contains: trackTitle };

    const [reviews, total] = await Promise.all([
      prisma.review.findMany({
        where,
        include: {
          user: {
            select: { id: true, username: true, displayName: true, profileImage: true },
          },
          _count: { select: { comments: true, likes: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: cursor ? 1 : 0,
        take: limit,
        ...(cursor ? { cursor: { id: cursor } } : {}),
      }),
      prisma.review.count({ where }),
    ]);

    // Se o usuário estiver logado, marca quais reviews ele curtiu
    let likedReviewIds = new Set();
    if (req.user) {
      const likes = await prisma.like.findMany({
        where: {
          userId: req.user.id,
          reviewId: { in: reviews.map((r) => r.id) },
        },
        select: { reviewId: true },
      });
      likedReviewIds = new Set(likes.map((l) => l.reviewId));
    }

    const enriched = reviews.map((r) => ({
      ...r,
      isLikedByUser: likedReviewIds.has(r.id),
    }));

    res.json({ reviews: enriched, total, hasMore: total > reviews.length });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/reviews/user/:userId
 * Lista avaliações de um usuário específico.
 */
async function getByUser(req, res, next) {
  try {
    const { userId } = req.params;
    const { limit: limitParam, cursor } = req.query;
    const limit = Math.min(parseInt(limitParam, 10) || 20, 50);

    const where = { userId };

    const [reviews, total] = await Promise.all([
      prisma.review.findMany({
        where,
        include: {
          user: {
            select: { id: true, username: true, displayName: true, profileImage: true },
          },
          _count: { select: { comments: true, likes: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: cursor ? 1 : 0,
        take: limit,
        ...(cursor ? { cursor: { id: cursor } } : {}),
      }),
      prisma.review.count({ where }),
    ]);

    // Marca likes do usuário logado
    let likedReviewIds = new Set();
    if (req.user) {
      const likes = await prisma.like.findMany({
        where: {
          userId: req.user.id,
          reviewId: { in: reviews.map((r) => r.id) },
        },
        select: { reviewId: true },
      });
      likedReviewIds = new Set(likes.map((l) => l.reviewId));
    }

    const enriched = reviews.map((r) => ({
      ...r,
      isLikedByUser: likedReviewIds.has(r.id),
    }));

    res.json({ reviews: enriched, total });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/reviews
 * Cria uma nova avaliação.
 */
async function create(req, res, next) {
  try {
    const {
      spotifyTrackId,
      trackTitle,
      trackArtist,
      trackCover,
      trackAlbum,
      trackDurationMs,
      rating,
      comment,
      aiDescription,
    } = req.body;

    if (!trackTitle || !trackArtist) {
      return res.status(400).json({ error: 'trackTitle e trackArtist são obrigatórios.' });
    }

    if (rating === undefined || rating < 0.5 || rating > 5) {
      return res.status(400).json({ error: 'A nota deve ser entre 0.5 e 5.' });
    }

    // Verifica se já existe avaliação deste usuário para esta música
    if (spotifyTrackId) {
      const existing = await prisma.review.findFirst({
        where: {
          userId: req.user.id,
          spotifyTrackId,
        },
      });
      if (existing) {
        return res.status(409).json({ error: 'Você já avaliou esta música.' });
      }
    }

    const review = await prisma.review.create({
      data: {
        userId: req.user.id,
        spotifyTrackId: spotifyTrackId || '',
        trackTitle,
        trackArtist,
        trackCover: trackCover || null,
        trackAlbum: trackAlbum || null,
        trackDurationMs: trackDurationMs || null,
        rating: Math.round(rating * 2) / 2, // Arredonda para 0.5
        comment: comment || null,
        aiDescription: aiDescription || null,
      },
      include: {
        user: {
          select: { id: true, username: true, displayName: true, profileImage: true },
        },
        _count: { select: { comments: true, likes: true } },
      },
    });

    res.status(201).json({ review });
  } catch (err) {
    next(err);
  }
}

/**
 * PUT /api/reviews/:id
 * Edita uma avaliação (apenas o autor).
 */
async function update(req, res, next) {
  try {
    const { id } = req.params;
    const { rating, comment } = req.body;

    const review = await prisma.review.findUnique({
      where: { id },
      select: { userId: true },
    });

    if (!review) {
      return res.status(404).json({ error: 'Avaliação não encontrada.' });
    }

    if (review.userId !== req.user.id) {
      return res.status(403).json({ error: 'Você só pode editar suas próprias avaliações.' });
    }

    const updateData = { isEdited: true };
    if (rating !== undefined) updateData.rating = Math.round(rating * 2) / 2;
    if (comment !== undefined) updateData.comment = comment || null;

    const updated = await prisma.review.update({
      where: { id },
      data: updateData,
      include: {
        user: {
          select: { id: true, username: true, displayName: true, profileImage: true },
        },
        _count: { select: { comments: true, likes: true } },
      },
    });

    res.json({ review: updated });
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /api/reviews/:id
 * Deleta uma avaliação (apenas o autor).
 */
async function remove(req, res, next) {
  try {
    const { id } = req.params;

    const review = await prisma.review.findUnique({
      where: { id },
      select: { userId: true },
    });

    if (!review) {
      return res.status(404).json({ error: 'Avaliação não encontrada.' });
    }

    if (review.userId !== req.user.id) {
      return res.status(403).json({ error: 'Você só pode deletar suas próprias avaliações.' });
    }

    await prisma.review.delete({ where: { id } });
    res.json({ message: 'Avaliação deletada.' });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/reviews/:id
 * Busca uma avaliação por ID.
 */
async function getById(req, res, next) {
  try {
    const review = await prisma.review.findUnique({
      where: { id: req.params.id },
      include: {
        user: { select: { id: true, username: true, displayName: true, profileImage: true } },
        _count: { select: { comments: true, likes: true } },
      },
    });
    if (!review) return res.status(404).json({ error: 'Avaliação não encontrada.' });
    res.json({ review });
  } catch (err) { next(err); }
}

module.exports = {
  getFeed: getAll,
  getReviews: getAll,
  getReviewById: getById,
  createReview: create,
  updateReview: update,
  deleteReview: remove,
};
