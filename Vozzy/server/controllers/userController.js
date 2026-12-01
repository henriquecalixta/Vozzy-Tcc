// ============================================
// VOZZY - Controller de Usuários / Perfil
// ============================================
const prisma = require('../config/database');

/**
 * GET /api/users/:username
 * Busca o perfil público de um usuário pelo username.
 */
async function getProfile(req, res, next) {
  try {
    const { username } = req.params;

    const user = await prisma.user.findUnique({
      where: { username: username.toLowerCase() },
      select: {
        id: true,
        username: true,
        displayName: true,
        profileImage: true,
        bannerImage: true,
        bio: true,
        createdAt: true,
        _count: {
          select: { reviews: true, followers: true, following: true },
        },
      },
    });

    if (!user) {
      return res.status(404).json({ error: 'Usuário não encontrado.' });
    }

    // Verifica se o perfil solicitado é do usuário logado
    const isOwnProfile = req.user?.id === user.id;

    // Verifica se o usuário logado segue este perfil
    let isFollowing = false;
    if (req.user && !isOwnProfile) {
      const follow = await prisma.follow.findUnique({
        where: {
          followerId_followingId: {
            followerId: req.user.id,
            followingId: user.id,
          },
        },
      });
      isFollowing = !!follow;
    }

    res.json({ user: { ...user, isOwnProfile, isFollowing } });
  } catch (err) {
    next(err);
  }
}

/**
 * PUT /api/users/profile
 * Atualiza o perfil do usuário logado.
 */
async function updateProfile(req, res, next) {
  try {
    const { username, displayName, bio, profileImage, bannerImage } = req.body;
    const updateData = {};

    if (username) {
      const cleanUsername = username.toLowerCase().trim().replace(/^@/, '');

      // Validação do @username
      if (!/^[a-z0-9_]{3,20}$/.test(cleanUsername)) {
        return res.status(400).json({
          error: 'O @username deve ter entre 3 e 20 caracteres (letras, números e _).',
        });
      }

      // Verifica se o username é o mesmo (não precisa checar limite)
      const currentUser = await prisma.user.findUnique({
        where: { id: req.user.id },
        select: { username: true, lastUsernameChange: true },
      });

      if (cleanUsername !== currentUser.username) {
        // Verifica limite de 1 semana
        if (currentUser.lastUsernameChange) {
          const lastChange = new Date(currentUser.lastUsernameChange);
          const oneWeekMs = 7 * 24 * 60 * 60 * 1000;
          const nextAllowed = new Date(lastChange.getTime() + oneWeekMs);

          if (Date.now() < nextAllowed.getTime()) {
            const diffMs = nextAllowed.getTime() - Date.now();
            const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
            const hours = Math.floor((diffMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
            const timeLeft = days > 0 ? `${days}d ${hours}h` : `${hours}h`;
            return res.status(429).json({
              error: `Você só pode alterar o @username uma vez por semana. Tente novamente em ${timeLeft}.`,
              retryAfter: nextAllowed.toISOString(),
            });
          }
        }

        // Verifica se o novo username já está em uso
        const existing = await prisma.user.findFirst({
          where: {
            username: cleanUsername,
            NOT: { id: req.user.id },
          },
        });
        if (existing) {
          return res.status(409).json({ error: 'Este @username já está em uso.' });
        }

        updateData.username = cleanUsername;
        updateData.lastUsernameChange = new Date();
      }
    }

    if (displayName !== undefined) {
      const name = displayName.trim();
      if (name.length > 50) {
        return res.status(400).json({ error: 'O nome de exibição deve ter no máximo 50 caracteres.' });
      }
      updateData.displayName = name || null;
    }
    if (bio !== undefined) {
      if (bio && bio.length > 300) {
        return res.status(400).json({ error: 'A biografia deve ter no máximo 300 caracteres.' });
      }
      updateData.bio = bio || null;
    }
    if (profileImage !== undefined) updateData.profileImage = profileImage || null;
    if (bannerImage !== undefined) updateData.bannerImage = bannerImage || null;

    const user = await prisma.user.update({
      where: { id: req.user.id },
      data: updateData,
      select: {
        id: true,
        username: true,
        displayName: true,
        email: true,
        profileImage: true,
        bannerImage: true,
        bio: true,
      },
    });

    res.json({ user });
  } catch (err) {
    if (err.code === 'P2002') {
      return res.status(409).json({ error: 'Este nome de usuário já está em uso.' });
    }
    next(err);
  }
}

/**
 * GET /api/users/search?q=...
 * Busca usuários por username (para busca global).
 */
async function searchUsers(req, res, next) {
  try {
    const { q } = req.query;

    if (!q || q.trim().length < 2) {
      return res.status(400).json({ error: 'A busca deve ter pelo menos 2 caracteres.' });
    }

    const searchTerm = q.trim().toLowerCase();
    const users = await prisma.user.findMany({
      where: {
        OR: [
          { username: { contains: searchTerm } },
          { displayName: { contains: searchTerm } },
        ],
      },
      select: {
        id: true,
        username: true,
        displayName: true,
        profileImage: true,
        bio: true,
        _count: { select: { reviews: true, followers: true } },
      },
      take: 10,
    });

    res.json({ users });
  } catch (err) {
    next(err);
  }
}

module.exports = { getProfile, updateProfile, searchUsers };
