// ============================================
// VOZZY - Módulo de API (Cliente HTTP)
// ============================================
// Camada centralizada para todas as requisições ao backend.

const API = (() => {
  const BASE = '/api';

  // ==================== RATE LIMIT PROTECTION ====================
  // Cooldown global: se o backend retorna 429, todas as requisições pausam
  let cooldownUntil = 0;
  let cooldownTimer = null;

  // Fila de requisições duplicadas — evita múltiplas chamadas ao mesmo endpoint
  const pendingRequests = new Map(); // Map<cacheKey, Promise>

  /**
   * Espera o cooldown se estiver ativo.
   */
  function waitCooldown() {
    const now = Date.now();
    if (now < cooldownUntil) {
      return new Promise(resolve => setTimeout(resolve, cooldownUntil - now));
    }
    return Promise.resolve();
  }

  /**
   * Gera chave de cache para deduplicação de requisições.
   */
  function getCacheKey(endpoint, options) {
    return `${options.method || 'GET'}:${endpoint}:${options.body || ''}`;
  }

  /**
   * Função genérica de requisição com:
   * - Retry automático para 429 (backoff)
   * - Cooldown global para proteção
   * - Deduplicação de requisições simultâneas
   */
  async function request(endpoint, options = {}) {
    // Espera cooldown se ativo
    await waitCooldown();

    // Deduplica requisições GET simultâneas ao mesmo endpoint
    const cacheKey = getCacheKey(endpoint, options);
    if (pendingRequests.has(cacheKey)) {
      return pendingRequests.get(cacheKey);
    }

    const promise = _doRequest(endpoint, options);

    // Só deduplica GET (POST/PUT/DELETE não devem ser deduplicados)
    if (!options.method || options.method === 'GET') {
      pendingRequests.set(cacheKey, promise);
      promise.finally(() => pendingRequests.delete(cacheKey));
    }

    return promise;
  }

  /**
   * Executa a requisição real com retry para429.
   */
  async function _doRequest(endpoint, options = {}, retryCount = 0) {
    const maxRetries = 2;
    const url = `${BASE}${endpoint}`;
    const config = {
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      ...options,
    };

    if (config.body && typeof config.body === 'object') {
      config.body = JSON.stringify(config.body);
    }

    let response;
    try {
      response = await fetch(url, config);
    } catch (fetchErr) {
      // Erro de rede — não é autenticação
      if (retryCount < maxRetries) {
        await new Promise(r => setTimeout(r, 1000 * Math.pow(2, retryCount)));
        return _doRequest(endpoint, options, retryCount + 1);
      }
      throw new Error('Erro de conexão. Verifique sua internet.');
    }

    // Tratamento 429 — Rate Limit
    if (response.status === 429) {
      const retryAfter = response.headers.get('retry-after');
      const waitSeconds = retryAfter ? parseInt(retryAfter, 10) : 5;

      if (waitSeconds > 300) {
        // Cooldown longo (>5min) — ativa cooldown global
        cooldownUntil = Date.now() + waitSeconds * 1000;
        console.warn(`[API] Rate limit longo (${waitSeconds}s). Cooldown global ativado.`);
        throw new Error('Serviço em manutenção. Tente novamente mais tarde.');
      }

      if (retryCount < maxRetries) {
        const delay = Math.max(waitSeconds * 1000, 1000 * Math.pow(2, retryCount));
        console.log(`[API] Rate limit — retry em ${Math.round(delay / 1000)}s...`);
        await new Promise(r => setTimeout(r, delay));
        return _doRequest(endpoint, options, retryCount + 1);
      }
    }

    const data = await response.json();

    if (!response.ok) {
      const error = new Error(data.error || 'Erro na requisição');
      error.status = response.status;
      error.data = data;
      throw error;
    }

    return data;
  }

  // ==================== AUTH ====================
  const auth = {
    register: (username, email, password) =>
      request('/auth/register', {
        method: 'POST',
        body: { username, email, password },
      }),

    login: (email, password) =>
      request('/auth/login', {
        method: 'POST',
        body: { email, password },
      }),

    logout: () => request('/auth/logout', { method: 'POST' }),

    me: () => request('/auth/me'),

    spotifyAuth: (codeVerifier, codeChallenge) =>
      request(`/auth/spotify?codeVerifier=${codeVerifier}&codeChallenge=${codeChallenge}`),

    spotifyLink: (code, codeVerifier) =>
      request('/auth/spotify/link', {
        method: 'POST',
        body: { code, codeVerifier },
      }),

    spotifyUnlink: () =>
      request('/auth/spotify/unlink', { method: 'POST' }),
  };

  // ==================== USERS ====================
  const users = {
    getProfile: (username) => request(`/users/${username}`),

    search: (query) => request(`/users/search?q=${encodeURIComponent(query)}`),

    updateProfile: (data) =>
      request('/users/profile', {
        method: 'PUT',
        body: data,
      }),
  };

  // ==================== REVIEWS ====================
  const reviews = {
    create: (data) =>
      request('/reviews', {
        method: 'POST',
        body: data,
      }),

    getAll: (params = {}) => {
      const query = new URLSearchParams(params).toString();
      return request(`/reviews?${query}`);
    },

    getFeed: (params = {}) => {
      const query = new URLSearchParams(params).toString();
      return request(`/reviews/feed?${query}`);
    },

    getById: (id) => request(`/reviews/${id}`),

    update: (id, data) =>
      request(`/reviews/${id}`, {
        method: 'PUT',
        body: data,
      }),

    delete: (id) =>
      request(`/reviews/${id}`, { method: 'DELETE' }),
  };

  // ==================== SPOTIFY ====================
  const spotify = {
    search: (query, limit = 20) =>
      request(`/spotify/search?q=${encodeURIComponent(query)}&limit=${limit}`),

    getTrack: (id) => request(`/spotify/track/${id}`),

    getTrends: () => request('/spotify/recommendations/trends'),

    getForYou: () => request(`/spotify/recommendations/for-you?_t=${Date.now()}`),

    getDiscover: () => request('/spotify/recommendations/discover'),

    getPreview: (title, artist) =>
      request(`/spotify/preview?title=${encodeURIComponent(title)}&artist=${encodeURIComponent(artist || '')}`),
  };

  // ==================== AI ====================
  const ai = {
    getDescription: (trackTitle, trackArtist, trackAlbum) =>
      request('/ai/description', {
        method: 'POST',
        body: { trackTitle, trackArtist, trackAlbum },
      }),
  };

  // ==================== PLAYLISTS ====================
  const playlists = {
    getMy: () => request('/playlists/my'),

    getUser: (username) => request(`/playlists/user/${username}`),

    getById: (id) => request(`/playlists/${id}`),

    create: (data) =>
      request('/playlists', {
        method: 'POST',
        body: data,
      }),

    delete: (id) =>
      request(`/playlists/${id}`, { method: 'DELETE' }),

    addTrack: (playlistId, trackData) =>
      request(`/playlists/${playlistId}/tracks`, {
        method: 'POST',
        body: trackData,
      }),

    removeTrack: (playlistId, trackId) =>
      request(`/playlists/${playlistId}/tracks/${trackId}`, {
        method: 'DELETE',
      }),
  };

  // ==================== SOCIAL ====================
  const social = {
    toggleFollow: (userId) =>
      request(`/social/follow/${userId}`, { method: 'POST' }),

    getFollowers: (username) => request(`/social/followers/${username}`),

    getFollowing: (username) => request(`/social/following/${username}`),

    toggleLike: (reviewId) =>
      request(`/social/like/${reviewId}`, { method: 'POST' }),

    addComment: (reviewId, content, parentId) =>
      request(`/social/comments/${reviewId}`, {
        method: 'POST',
        body: { content, parentId: parentId || undefined },
      }),

    getComments: (reviewId) => request(`/social/comments/${reviewId}`),

    deleteComment: (commentId) =>
      request(`/social/comments/${commentId}`, { method: 'DELETE' }),
  };

  // ==================== NOTIFICAÇÕES ====================
  const notifications = {
    getAll: () => request('/notifications'),
    getUnreadCount: () => request('/notifications/unread-count'),
    markAllRead: () => request('/notifications/read', { method: 'PUT' }),
  };

  return { auth, users, reviews, spotify, ai, playlists, social, notifications };
})();

// Torna disponível globalmente
window.API = API;
