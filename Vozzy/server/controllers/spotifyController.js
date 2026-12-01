// ============================================
// VOZZY - Controller de Spotify (Proxy)
// ============================================
// O front-end chama o backend, que repassa à API do Spotify.
// Isso protege as credenciais e evita problemas de CORS.

const prisma = require('../config/database');
const spotifyService = require('../services/spotifyService');

/**
 * GET /api/spotify/search?q=...
 * Busca faixas no Spotify (usa Client Credentials).
 */
async function search(req, res, next) {
  try {
    const { q, limit } = req.query;

    if (!q || q.trim().length < 2) {
      return res.status(400).json({ error: 'A busca deve ter pelo menos 2 caracteres.' });
    }

    try {
      const tracks = await spotifyService.searchTracks(q.trim(), Math.min(50, parseInt(limit, 10) || 20));
      res.json({ tracks });
    } catch (spotifyErr) {
      // Spotify indisponível (quota, rate limit, etc) — retorna vazio em vez de erro
      console.warn('Spotify search falhou:', spotifyErr.message);
      res.json({ tracks: [] });
    }
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/spotify/track/:id
 * Busca detalhes de uma faixa específica.
 */
async function getTrack(req, res, next) {
  try {
    try {
      const track = await spotifyService.getTrack(req.params.id);
      res.json({ track });
    } catch (spotifyErr) {
      console.warn('Spotify getTrack falhou:', spotifyErr.message);
      // Retorna dados básicos com o ID quando Spotify falha
      res.json({ track: { spotifyId: req.params.id, title: '', artist: '', cover: null, previewUrl: null } });
    }
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/spotify/recommendations/trends
 * Músicas em alta no mundo (Top 50 Global + Viral 50).
 */
async function getTrends(req, res, next) {
  try {
    const [topGlobal, viral] = await Promise.all([
      spotifyService.getGlobalTopTracks(25).catch(() => []),
      spotifyService.getViralTracks(25).catch(() => []),
    ]);

    const seen = new Set();
    const merged = [];

    for (const track of [...topGlobal, ...viral]) {
      if (!seen.has(track.spotifyId)) {
        seen.add(track.spotifyId);
        merged.push(track);
      }
    }

    res.json({ tracks: merged.slice(0, 50) });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/spotify/recommendations/for-you
 * Recomendações personalizadas baseadas no histórico do usuário.
 * Evita recomendar faixas que ele já ouve com muita frequência.
 */
async function getForYou(req, res, next) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { spotifyRefreshToken: true },
    });

    if (!user?.spotifyRefreshToken) {
      return res.status(400).json({
        error: 'Conta Spotify não vinculada.',
        needsSpotify: true,
      });
    }

    // Busca o token atualizado (usa a fila de renovação — previne race condition)
    const accessToken = await spotifyService.getRefreshedAccessToken(user.spotifyRefreshToken);

    // NOTA: O callback updateToken NÃO deve gravar no banco.
    // O spotifyService já gerencia a renovação de token internamente via fila.
    // Gravar o access_token no campo spotifyRefreshToken corromperia o refresh_token real.
    const updateToken = async () => {};

    // Busca histórico recente e top tracks
    const [recentlyPlayed, topShort, topMedium] = await Promise.all([
      spotifyService.getUserRecentlyPlayed(accessToken, null, updateToken).catch(() => []),
      spotifyService.getUserTopTracks(accessToken, null, updateToken, 'short_term').catch(() => []),
      spotifyService.getUserTopTracks(accessToken, null, updateToken, 'medium_term').catch(() => []),
    ]);

    // IDs das faixas que o usuário já ouve frequentemente (para excluir)
    const frequentIds = new Set([
      ...recentlyPlayed.map((t) => t.spotifyId),
      ...topShort.slice(0, 20).map((t) => t.spotifyId),
    ]);

    // Combine top medium e curto prazo para pegar gêneros/artistas de interesse
    const likedArtists = new Set();
    [...topShort, ...topMedium].forEach((t) => {
      likedArtists.add(t.artist);
    });

    // Pega artist IDs dos top tracks para usar como seeds
    const allTracks = [...topShort, ...topMedium];
    const seedTracks = allTracks
      .filter((t) => t.spotifyId)
      .map((t) => t.spotifyId);

    // Embaralha e pega até 5 seeds aleatórias para variedade
    const shuffled = seedTracks.sort(() => Math.random() - 0.5);
    const selectedSeeds = shuffled.slice(0, 5);

    // Busca recomendações do Spotify baseadas nos seeds (varia a cada chamada)
    let recommendations = [];
    if (selectedSeeds.length > 0) {
      try {
        const seedsParam = selectedSeeds.join(',');
        const recsData = await spotifyService.getRecommendations(
          selectedSeeds,
          accessToken,
          user.spotifyRefreshToken,
          updateToken
        );
        recommendations = (recsData.tracks || []).map((t) => ({
          spotifyId: t.id,
          title: t.name,
          artist: t.artists?.[0]?.name || 'Desconhecido',
          album: t.album?.name || null,
          cover: t.album?.images?.[0]?.url || null,
          previewUrl: t.preview_url || null,
        }));
        // Embaralha para variedade
        recommendations.sort(() => Math.random() - 0.5);
      } catch {
        // Fallback para top medium se a recommendations API falhar
      }
    }

    // Se não conseguiu recomendações, usa fallback do top medium
    if (recommendations.length === 0) {
      recommendations = [
        ...topMedium.filter((t) => !frequentIds.has(t.spotifyId)),
        ...recentlyPlayed.filter((t) => !frequentIds.has(t.spotifyId)).slice(0, 5),
      ];
    }

    // Remove duplicatas
    const seen = new Set();
    const unique = recommendations.filter((t) => {
      if (seen.has(t.spotifyId)) return false;
      seen.add(t.spotifyId);
      return true;
    });

    res.json({
      tracks: unique.slice(0, 50),
      artistHints: [...likedArtists].slice(0, 5),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/spotify/recommendations/discover
 * Faixas aleatórias para o usuário descobrir música nova.
 */
async function getDiscover(req, res, next) {
  try {
    const searches = [
      'indie 2024', 'electronic chill', 'jazz modern',
      'hip hop underground', 'rock alternativo', 'lo-fi beats',
      'soul brasileiro', 'k-pop hits', 'reggaeton',
      'classical crossover', 'r&b new', 'folk acustico',
    ];

    // Seleciona 4 termos aleatórios para buscar
    const shuffled = searches.sort(() => Math.random() - 0.5);
    const selected = shuffled.slice(0, 4);

    try {
      const results = await Promise.all(
        selected.map((q) => spotifyService.searchTracks(q, 5).catch(() => []))
      );

      // Combina e embaralha
      const allTracks = results.flat();
      const seen = new Set();
      const unique = allTracks.filter((t) => {
        if (seen.has(t.spotifyId)) return false;
        seen.add(t.spotifyId);
        return true;
      });

      // Shuffle Fisher-Yates
      for (let i = unique.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [unique[i], unique[j]] = [unique[j], unique[i]];
      }

      if (unique.length > 0) {
        res.json({ tracks: unique.slice(0, 50) });
      } else {
        // Spotify indisponível — retorna vazio, frontend usa fallback
        res.json({ tracks: [] });
      }
    } catch {
      res.json({ tracks: [] });
    }
  } catch (err) {
    next(err);
  }
}

// Cache para previews do Deezer (30min TTL)
const previewCache = new Map();

// Cleanup periódico do previewCache (a cada 10min)
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of previewCache) {
    if (now > entry.expiresAt) previewCache.delete(key);
  }
}, 10 * 60 * 1000);

/**
 * GET /api/spotify/preview?title=...&artist=...
 * Busca preview de 30s via API do Deezer (gratuita, sem auth).
 */
async function getPreview(req, res, next) {
  try {
    const { title, artist } = req.query;
    if (!title) {
      return res.status(400).json({ error: 'title é obrigatório.' });
    }

    const cacheKey = `${title}||${artist || ''}`;
    const cached = previewCache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
      return res.json({ previewUrl: cached.url });
    }

    // Estratégia: buscar título+artista primeiro, depois só título
    const queries = [
      `${title} ${artist || ''}`.trim(),
      title,
    ];

    let previewUrl = null;

    for (const q of queries) {
      if (previewUrl) break;

      const encoded = encodeURIComponent(q);
      const response = await fetch(`https://api.deezer.com/search?q=${encoded}&limit=5`);
      if (!response.ok) continue;

      const data = await response.json();
      const results = data.data || [];
      if (results.length === 0) continue;

      const searchTitle = title.toLowerCase().replace(/[-()]/g, ' ').replace(/\s+/g, ' ').trim();
      const searchArtist = (artist || '').toLowerCase().replace(/[-()]/g, ' ').replace(/\s+/g, ' ').trim();

      // 1) Match exato título + artista
      for (const track of results) {
        const tTitle = (track.title || '').toLowerCase().replace(/[-()]/g, ' ').replace(/\s+/g, ' ').trim();
        const tArtist = (track.artist?.name || '').toLowerCase().replace(/[-()]/g, ' ').replace(/\s+/g, ' ').trim();

        if ((tTitle.includes(searchTitle) || searchTitle.includes(tTitle)) &&
            (!searchArtist || tArtist.includes(searchArtist) || searchArtist.includes(tArtist))) {
          previewUrl = track.preview;
          break;
        }
      }

      // 2) Match só título
      if (!previewUrl) {
        for (const track of results) {
          const tTitle = (track.title || '').toLowerCase().replace(/[-()]/g, ' ').replace(/\s+/g, ' ').trim();
          if (tTitle.includes(searchTitle) || searchTitle.includes(tTitle)) {
            previewUrl = track.preview;
            break;
          }
        }
      }

      // 3) Fallback: primeiro resultado com preview
      if (!previewUrl) {
        for (const track of results) {
          if (track.preview) {
            previewUrl = track.preview;
            break;
          }
        }
      }
    }

    // Cache por 30 minutos (mesmo se null, para não refazer busca vazia)
    previewCache.set(cacheKey, {
      url: previewUrl,
      expiresAt: Date.now() + (previewUrl ? 30 : 5) * 60 * 1000,
    });

    res.json({ previewUrl });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  search,
  getTrack,
  getTrends,
  getForYou,
  getDiscover,
  getPreview,
};
