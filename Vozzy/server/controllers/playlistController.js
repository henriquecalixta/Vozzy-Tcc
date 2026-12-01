// ============================================
// VOZZY - Controller de Playlists
// ============================================
const prisma = require('../config/database');

/**
 * POST /api/playlists
 * Cria uma nova playlist.
 */
async function createPlaylist(req, res, next) {
  try {
    const { name, description, coverImage, isPublic } = req.body;

    if (!name || name.trim().length === 0) {
      return res.status(400).json({ error: 'Nome da playlist é obrigatório.' });
    }

    const playlist = await prisma.playlist.create({
      data: {
        userId: req.user.id,
        name: name.trim(),
        description: description || null,
        coverImage: coverImage || null,
        isPublic: isPublic !== false,
      },
      include: {
        _count: { select: { tracks: true } },
      },
    });

    res.status(201).json({ playlist });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/playlists
 * Lista playlists do usuário logado.
 */
async function getMyPlaylists(req, res, next) {
  try {
    const playlists = await prisma.playlist.findMany({
      where: { userId: req.user.id },
      include: {
        _count: { select: { tracks: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    res.json({ playlists });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/playlists/user/:username
 * Lista playlists públicas de um usuário.
 */
async function getUserPlaylists(req, res, next) {
  try {
    const user = await prisma.user.findUnique({
      where: { username: req.params.username.toLowerCase() },
      select: { id: true },
    });

    if (!user) {
      return res.status(404).json({ error: 'Usuário não encontrado.' });
    }

    const where = { userId: user.id };
    // Se não for o próprio usuário, mostra apenas públicas
    if (req.user?.id !== user.id) {
      where.isPublic = true;
    }

    const playlists = await prisma.playlist.findMany({
      where,
      include: {
        _count: { select: { tracks: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    res.json({ playlists });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/playlists/:id
 * Busca uma playlist com suas faixas.
 */
async function getPlaylist(req, res, next) {
  try {
    const playlist = await prisma.playlist.findUnique({
      where: { id: req.params.id },
      include: {
        user: {
          select: { id: true, username: true, profileImage: true },
        },
        tracks: {
          orderBy: { addedAt: 'asc' },
        },
        _count: { select: { tracks: true } },
      },
    });

    if (!playlist) {
      return res.status(404).json({ error: 'Playlist não encontrada.' });
    }

    // Verifica acesso
    if (!playlist.isPublic && playlist.userId !== req.user?.id) {
      return res.status(403).json({ error: 'Esta playlist é privada.' });
    }

    res.json({ playlist });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/playlists/:id/tracks
 * Adiciona uma faixa à playlist.
 */
async function addTrack(req, res, next) {
  try {
    const { spotifyTrackId, trackTitle, trackArtist, trackCover } = req.body;

    if (!spotifyTrackId || !trackTitle || !trackArtist) {
      return res.status(400).json({ error: 'Dados da faixa são obrigatórios.' });
    }

    const playlist = await prisma.playlist.findUnique({
      where: { id: req.params.id },
      select: { userId: true },
    });

    if (!playlist) {
      return res.status(404).json({ error: 'Playlist não encontrada.' });
    }

    if (playlist.userId !== req.user.id) {
      return res.status(403).json({ error: 'Você só pode editar suas próprias playlists.' });
    }

    // Verifica se a faixa já existe na playlist
    const existing = await prisma.playlistTrack.findFirst({
      where: {
        playlistId: req.params.id,
        spotifyTrackId,
      },
    });

    if (existing) {
      return res.status(409).json({ error: 'Esta faixa já está na playlist.' });
    }

    const track = await prisma.playlistTrack.create({
      data: {
        playlistId: req.params.id,
        spotifyTrackId,
        trackTitle,
        trackArtist,
        trackCover: trackCover || null,
      },
    });

    // Atualiza a playlist para refletir a mudança
    await prisma.playlist.update({
      where: { id: req.params.id },
      data: { updatedAt: new Date() },
    });

    res.status(201).json({ track });
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /api/playlists/:id/tracks/:trackId
 * Remove uma faixa da playlist.
 */
async function removeTrack(req, res, next) {
  try {
    const playlist = await prisma.playlist.findUnique({
      where: { id: req.params.id },
      select: { userId: true },
    });

    if (!playlist) {
      return res.status(404).json({ error: 'Playlist não encontrada.' });
    }

    if (playlist.userId !== req.user.id) {
      return res.status(403).json({ error: 'Você só pode editar suas próprias playlists.' });
    }

    await prisma.playlistTrack.delete({
      where: { id: req.params.trackId },
    });

    res.json({ message: 'Faixa removida da playlist.' });
  } catch (err) {
    if (err.code === 'P2025') {
      return res.status(404).json({ error: 'Faixa não encontrada na playlist.' });
    }
    next(err);
  }
}

/**
 * DELETE /api/playlists/:id
 * Deleta uma playlist.
 */
async function deletePlaylist(req, res, next) {
  try {
    const playlist = await prisma.playlist.findUnique({
      where: { id: req.params.id },
      select: { userId: true },
    });

    if (!playlist) {
      return res.status(404).json({ error: 'Playlist não encontrada.' });
    }

    if (playlist.userId !== req.user.id) {
      return res.status(403).json({ error: 'Você só pode deletar suas próprias playlists.' });
    }

    await prisma.playlist.delete({ where: { id: req.params.id } });
    res.json({ message: 'Playlist deletada com sucesso.' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createPlaylist,
  getMyPlaylists,
  getUserPlaylists,
  getPlaylist,
  addTrack,
  removeTrack,
  deletePlaylist,
};
