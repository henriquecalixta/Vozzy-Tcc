// ============================================
// VOZZY - Controller Social (Seguir, Curtir, Comentar)
// ============================================
const prisma = require('../config/database');
const { createNotification } = require('./notificationController');

// ==================== SEGUIR / DEIXAR DE SEGUIR ====================

/**
 * POST /api/social/follow/:userId
 * Segui ou deixar de seguir um usuário (toggle).
 */
async function toggleFollow(req, res, next) {
  try {
    const { userId } = req.params;

    if (userId === req.user.id) {
      return res.status(400).json({ error: 'Você não pode seguir a si mesmo.' });
    }

    const targetUser = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, username: true },
    });

    if (!targetUser) {
      return res.status(404).json({ error: 'Usuário não encontrado.' });
    }

    const existingFollow = await prisma.follow.findUnique({
      where: {
        followerId_followingId: {
          followerId: req.user.id,
          followingId: userId,
        },
      },
    });

    if (existingFollow) {
      // Já segue → remove
      await prisma.follow.delete({
        where: { id: existingFollow.id },
      });

      const followerCount = await prisma.follow.count({
        where: { followingId: userId },
      });

      return res.json({
        action: 'unfollowed',
        following: false,
        followerCount,
      });
    }

    // Não segue → cria
    await prisma.follow.create({
      data: {
        followerId: req.user.id,
        followingId: userId,
      },
    });

    // Cria notificação
    const follower = await prisma.user.findUnique({ where: { id: req.user.id }, select: { username: true, displayName: true } });
    createNotification(userId, 'follow', req.user.id, null, `${follower.displayName || follower.username} começou a te seguir`);

    const followerCount = await prisma.follow.count({
      where: { followingId: userId },
    });

    res.json({
      action: 'followed',
      following: true,
      followerCount,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/social/followers/:username
 * Lista seguidores de um usuário.
 */
async function getFollowers(req, res, next) {
  try {
    const user = await prisma.user.findUnique({
      where: { username: req.params.username.toLowerCase() },
      select: { id: true },
    });

    if (!user) {
      return res.status(404).json({ error: 'Usuário não encontrado.' });
    }

    const followers = await prisma.follow.findMany({
      where: { followingId: user.id },
      include: {
        follower: {
          select: { id: true, username: true, displayName: true, profileImage: true, bio: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    // Se o viewer está logado, marca quais seguidores ele segue
    let followingIds = new Set();
    if (req.user) {
      const following = await prisma.follow.findMany({
        where: { followerId: req.user.id },
        select: { followingId: true },
      });
      followingIds = new Set(following.map(f => f.followingId));
    }

    res.json({
      followers: followers.map((f) => ({
        ...f.follower,
        isFollowing: followingIds.has(f.follower.id),
      })),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/social/following/:username
 * Lista quem um usuário segue.
 */
async function getFollowing(req, res, next) {
  try {
    const user = await prisma.user.findUnique({
      where: { username: req.params.username.toLowerCase() },
      select: { id: true },
    });

    if (!user) {
      return res.status(404).json({ error: 'Usuário não encontrado.' });
    }

    const following = await prisma.follow.findMany({
      where: { followerId: user.id },
      include: {
        following: {
          select: { id: true, username: true, displayName: true, profileImage: true, bio: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    // Se o viewer está logado, marca quais usuários ele também segue
    let followingIds = new Set();
    if (req.user) {
      const myFollowing = await prisma.follow.findMany({
        where: { followerId: req.user.id },
        select: { followingId: true },
      });
      followingIds = new Set(myFollowing.map(f => f.followingId));
    }

    res.json({
      following: following.map((f) => ({
        ...f.following,
        isFollowing: followingIds.has(f.following.id),
      })),
    });
  } catch (err) {
    next(err);
  }
}

// ==================== CURTIR / DESCURTIR ====================

/**
 * POST /api/social/like/:reviewId
 * Curtir ou descrtir uma avaliação (toggle).
 */
async function toggleLike(req, res, next) {
  try {
    const { reviewId } = req.params;

    const review = await prisma.review.findUnique({
      where: { id: reviewId },
      select: { id: true, userId: true },
    });

    if (!review) {
      return res.status(404).json({ error: 'Avaliação não encontrada.' });
    }

    const existingLike = await prisma.like.findUnique({
      where: {
        userId_reviewId: {
          userId: req.user.id,
          reviewId,
        },
      },
    });

    if (existingLike) {
      await prisma.like.delete({ where: { id: existingLike.id } });

      const likeCount = await prisma.like.count({ where: { reviewId } });

      return res.json({
        action: 'unliked',
        isLiked: false,
        likeCount,
      });
    }

    await prisma.like.create({
      data: { userId: req.user.id, reviewId },
    });

    // Cria notificação para o autor da avaliação
    const liker = await prisma.user.findUnique({ where: { id: req.user.id }, select: { username: true, displayName: true } });
    const reviewData = await prisma.review.findUnique({ where: { id: reviewId }, select: { trackTitle: true, trackArtist: true } });
    createNotification(review.userId, 'like', req.user.id, reviewId, `${liker.displayName || liker.username} curtiu sua avaliação de "${reviewData?.trackTitle || 'música'}" — ${reviewData?.trackArtist || ''}`);

    const likeCount = await prisma.like.count({ where: { reviewId } });

    res.json({
      action: 'liked',
      isLiked: true,
      likeCount,
    });
  } catch (err) {
    next(err);
  }
}

// ==================== COMENTÁRIOS ====================

/**
 * POST /api/social/comments/:reviewId
 * Adiciona um comentário em uma avaliação.
 */
async function addComment(req, res, next) {
  try {
    const { reviewId } = req.params;
    const { content, parentId } = req.body;

    if (!content || content.trim().length === 0) {
      return res.status(400).json({ error: 'O conteúdo do comentário é obrigatório.' });
    }

    if (content.length > 500) {
      return res.status(400).json({ error: 'O comentário deve ter no máximo 500 caracteres.' });
    }

    const review = await prisma.review.findUnique({
      where: { id: reviewId },
      select: { id: true },
    });

    if (!review) {
      return res.status(404).json({ error: 'Avaliação não encontrada.' });
    }

    // Se tem parentId, verifica se o comentário pai existe e pertence à mesma review
    if (parentId) {
      const parentComment = await prisma.comment.findUnique({
        where: { id: parentId },
        select: { id: true, reviewId: true },
      });

      if (!parentComment || parentComment.reviewId !== reviewId) {
        return res.status(400).json({ error: 'Comentário pai não encontrado.' });
      }
    }

    const comment = await prisma.comment.create({
      data: {
        userId: req.user.id,
        reviewId,
        parentId: parentId || null,
        content: content.trim(),
      },
      include: {
        user: {
          select: { id: true, username: true, displayName: true, profileImage: true },
        },
      },
    });

    // Cria notificação para o autor da avaliação
    const commenter = await prisma.user.findUnique({ where: { id: req.user.id }, select: { username: true, displayName: true } });
    const reviewData = await prisma.review.findUnique({ where: { id: reviewId }, select: { trackTitle: true, trackArtist: true } });
    createNotification(review.userId, 'comment', req.user.id, reviewId, `${commenter.displayName || commenter.username} comentou na sua avaliação de "${reviewData?.trackTitle || 'música'}"`);

    // Se é reply, notifica o autor do comentário pai também
    if (parentId) {
      const parentComment = await prisma.comment.findUnique({
        where: { id: parentId },
        select: { userId: true },
      });
      if (parentComment) {
        createNotification(parentComment.userId, 'comment', req.user.id, reviewId, `${commenter.displayName || commenter.username} respondeu seu comentário em "${reviewData?.trackTitle || 'música'}"`);
      }
    }

    res.status(201).json({ comment });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/social/comments/:reviewId
 * Lista comentários de uma avaliação.
 */
async function getComments(req, res, next) {
  try {
    const comments = await prisma.comment.findMany({
      where: {
        reviewId: req.params.reviewId,
        parentId: null, // Apenas comentários raiz
      },
      include: {
        user: {
          select: { id: true, username: true, displayName: true, profileImage: true },
        },
        replies: {
          include: {
            user: {
              select: { id: true, username: true, displayName: true, profileImage: true },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    res.json({ comments });
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /api/social/comments/:commentId
 * Deleta um comentário (apenas o autor).
 */
async function deleteComment(req, res, next) {
  try {
    const comment = await prisma.comment.findUnique({
      where: { id: req.params.commentId },
      select: { userId: true },
    });

    if (!comment) {
      return res.status(404).json({ error: 'Comentário não encontrado.' });
    }

    if (comment.userId !== req.user.id) {
      return res.status(403).json({ error: 'Você só pode deletar seus próprios comentários.' });
    }

    await prisma.comment.delete({ where: { id: req.params.commentId } });
    res.json({ message: 'Comentário deletado.' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  toggleFollow,
  getFollowers,
  getFollowing,
  toggleLike,
  addComment,
  getComments,
  deleteComment,
};
