// ============================================
// VOZZY - Controller de Notificações
// ============================================
const prisma = require('../config/database');

/**
 * Cria uma notificação.
 * Usado internamente por outros controllers (follow, like, comment).
 */
async function createNotification(userId, type, fromUserId, reviewId, content) {
  try {
    // Não cria notificação se o usuário é ele mesmo
    if (fromUserId && userId === fromUserId) return null;

    return await prisma.notification.create({
      data: {
        userId,
        type,
        fromUserId: fromUserId || null,
        reviewId: reviewId || null,
        content: content || null,
      },
    });
  } catch (err) {
    console.error('[Notification] Erro ao criar:', err.message);
    return null;
  }
}

/**
 * GET /api/notifications
 * Lista notificações do usuário logado (mais recentes primeiro).
 */
async function getNotifications(req, res, next) {
  try {
    const notifications = await prisma.notification.findMany({
      where: { userId: req.user.id },
      include: {
        fromUser: {
          select: { id: true, username: true, profileImage: true },
        },
        review: {
          select: { id: true, trackTitle: true, trackArtist: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });

    const unreadCount = await prisma.notification.count({
      where: { userId: req.user.id, read: false },
    });

    res.json({ notifications, unreadCount });
  } catch (err) {
    next(err);
  }
}

/**
 * PUT /api/notifications/read
 * Marca todas as notificações como lidas.
 */
async function markAllRead(req, res, next) {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.user.id, read: false },
      data: { read: true },
    });

    res.json({ message: 'Notificações marcadas como lidas.' });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/notifications/unread-count
 * Retorna a contagem de não lidas.
 */
async function getUnreadCount(req, res, next) {
  try {
    const count = await prisma.notification.count({
      where: { userId: req.user.id, read: false },
    });

    res.json({ unreadCount: count });
  } catch (err) {
    next(err);
  }
}

/**
 * PUT /api/notifications/:id/read
 * Marca uma notificação como lida.
 */
async function markOneRead(req, res, next) {
  try {
    const notification = await prisma.notification.findUnique({
      where: { id: req.params.id },
      select: { userId: true },
    });

    if (!notification || notification.userId !== req.user.id) {
      return res.status(404).json({ error: 'Notificação não encontrada.' });
    }

    await prisma.notification.update({
      where: { id: req.params.id },
      data: { read: true },
    });

    res.json({ message: 'Notificação marcada como lida.' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createNotification,
  getNotifications,
  markAllRead,
  markOneRead,
  getUnreadCount,
};
