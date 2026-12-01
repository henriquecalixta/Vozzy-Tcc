// ============================================
// VOZZY - Serviço de Integração com Spotify
// ============================================
// Centraliza TODA a comunicação com a API do Spotify.
//
// Otimizações implementadas:
//   1. Token caching: access_token reutilizado durante toda a validade (3600s)
//   2. Data caching: dados de faixas/armazenados em memória com TTL
//   3. Rate limit: retry automático com backoff exponencial para 429
//   4. Mutex de token: previne refresh concorrente

const env = require('../config/env');

const SPOTIFY_API = 'https://api.spotify.com/v1';
const SPOTIFY_ACCOUNTS = 'https://accounts.spotify.com';

// ==================== TOKEN CACHE ====================

let clientToken = null;
let clientTokenExpiresAt = 0;
let clientTokenPromise = null;

// ==================== DATA CACHE (Map + TTL) ====================

class SpotifyCache {
  constructor(defaultTTL = 5 * 60 * 1000) {
    this.cache = new Map();
    this.defaultTTL = defaultTTL;
  }

  /**
   * Busca item no cache. Retorna null se expirado ou não encontrado.
   */
  get(key) {
    const entry = this.cache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      return null;
    }
    return entry.value;
  }

  /**
   * Armazena item no cache com TTL personalizado.
   */
  set(key, value, ttl) {
    this.cache.set(key, {
      value,
      expiresAt: Date.now() + (ttl || this.defaultTTL),
    });
  }

  /**
   * Remove item específico do cache.
   */
  delete(key) {
    this.cache.delete(key);
  }

  /**
   * Limpa todo o cache.
   */
  clear() {
    this.cache.clear();
  }

  /**
   * Retorna estatísticas do cache.
   */
  stats() {
    let valid = 0;
    let expired = 0;
    const now = Date.now();
    for (const [, entry] of this.cache) {
      if (now > entry.expiresAt) expired++;
      else valid++;
    }
    return { total: this.cache.size, valid, expired };
  }

  /**
   * Remove itens expirados do cache.
   */
  cleanup() {
    const now = Date.now();
    for (const [key, entry] of this.cache) {
      if (now > entry.expiresAt) this.cache.delete(key);
    }
  }
}

// Cache de dados: 5 minutos por padrão
const dataCache = new SpotifyCache(5 * 60 * 1000);

// Cache de trends/discover: 15 minutos (dados menos voláteis)
const trendsCache = new SpotifyCache(15 * 60 * 1000);

// Cleanup automático a cada 10 minutos
setInterval(() => {
  dataCache.cleanup();
  trendsCache.cleanup();
}, 10 * 60 * 1000);

// ==================== LOGGING ====================

function logSpotify(context, message) {
  const ts = new Date().toISOString().substring(11, 19);
  console.log(`  [Spotify ${ts}] [${context}] ${message}`);
}

// ==================== VALIDAÇÃO DO .env ====================

function validateCredentials() {
  const id = env.SPOTIFY_CLIENT_ID;
  const secret = env.SPOTIFY_CLIENT_SECRET;

  if (!id || !secret) {
    logSpotify('CONFIG', '❌ SPOTIFY_CLIENT_ID ou SPOTIFY_CLIENT_SECRET não definidos no .env');
    return false;
  }

  if (id.includes('sua_chave') || id.includes('seu_') || id.includes('trocar') ||
      secret.includes('sua_chave') || secret.includes('seu_') || secret.includes('trocar')) {
    logSpotify('CONFIG', '❌ Credenciais do Spotify contêm valores placeholder');
    return false;
  }

  logSpotify('CONFIG', `✅ Credenciais OK (ID: ${id.substring(0, 5)}...)`);
  return true;
}

const credentialsValid = validateCredentials();

// ==================== TOKEN CACHING ====================

/**
 * Obtém um token de acesso via Client Credentials.
 * - Reutiliza token existente se ainda válido
 * - Previne refresh concorrente (mutex)
 * - Renova 60s antes de expirar
 */
async function getClientAccessToken() {
  // Token ainda válido? Retorna direto (sem chamada HTTP)
  if (clientToken && Date.now() < clientTokenExpiresAt) {
    return clientToken;
  }

  // Já tem um refresh em andamento? Espera ele terminar
  if (clientTokenPromise) {
    return clientTokenPromise;
  }

  clientTokenPromise = (async () => {
    try {
      if (!credentialsValid) {
        throw new Error(
          'Credenciais do Spotify não configuradas. ' +
          'Defina SPOTIFY_CLIENT_ID e SPOTIFY_CLIENT_SECRET no .env'
        );
      }

      const credentials = Buffer.from(
        `${env.SPOTIFY_CLIENT_ID}:${env.SPOTIFY_CLIENT_SECRET}`
      ).toString('base64');

      logSpotify('TOKEN', 'Solicitando novo token Client Credentials...');

      const response = await fetch(`${SPOTIFY_ACCOUNTS}/api/token`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${credentials}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({ grant_type: 'client_credentials' }),
      });

      if (!response.ok) {
        const errorBody = await response.json().catch(() => ({}));
        const errMsg = errorBody.error_description || `HTTP ${response.status}`;
        logSpotify('TOKEN', `❌ Falha: ${errMsg}`);
        throw new Error(`Erro ao obter token do Spotify: ${errMsg}`);
      }

      const data = await response.json();
      clientToken = data.access_token;
      // Renova 60s antes de expirar (token dura 3600s = 1h)
      clientTokenExpiresAt = Date.now() + (data.expires_in - 60) * 1000;

      logSpotify('TOKEN', `✅ Token obtido (expira em ${data.expires_in}s, reutilizado por ~${data.expires_in - 60}s)`);
      return clientToken;
    } finally {
      clientTokenPromise = null;
    }
  })();

  return clientTokenPromise;
}

// ==================== RATE LIMIT RETRY ====================

/**
 * Aguarda um tempo específico (usado para retry de 429).
 */
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Faz uma requisição à API do Spotify com retry automático para 429.
 * - Lê o header Retry-After e aguarda antes de retry
 * - Retry exponencial: 1s, 2s, 4s (máx 3 tentativas)
 * - Retorna null se todas as tentativas falharem (caller usa fallback)
 */
async function spotifyApiFetch(url, token, options = {}) {
  const fullUrl = url.startsWith('http') ? url : `${SPOTIFY_API}${url}`;
  const maxRetries = 2;
  const baseDelay = 1000;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const response = await fetch(fullUrl, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        ...options.headers,
      },
    });

    // Sucesso
    if (response.status !== 429) {
      return response;
    }

    // 429 — Too Many Requests / Quota Exceeded
    const retryAfterHeader = response.headers.get('retry-after');
    const retrySeconds = retryAfterHeader ? parseInt(retryAfterHeader, 10) : 0;

    // Se retry-after é muito grande (>5min), não vale a pena retry
    if (retrySeconds > 300) {
      const hours = Math.round(retrySeconds / 3600 * 10) / 10;
      logSpotify('429', `Quota excedida (retry-after: ${retrySeconds}s ≈ ${hours}h). Sem retry.`);
      return null;
    }

    // Retry com backoff exponencial (limitado pelo Retry-After)
    const delay = Math.max(retrySeconds * 1000, baseDelay * Math.pow(2, attempt));
    const delaySec = Math.round(delay / 1000);
    logSpotify('429', `Tentativa ${attempt + 1}/${maxRetries + 1}. Aguardando ${delaySec}s...`);

    await sleep(delay);
  }

  logSpotify('429', 'Todas as tentativas de retry falharam.');
  return null;
}

// ==================== REFRESH TOKEN LOCK (fila de renovação) ====================

// Cada refresh_token em uso tem sua própria fila de promessas
// Evita que múltiplas requisições simultâneas disparem refreshes concorrentes
const refreshQueues = new Map(); // Map<refreshToken, Promise<newAccessToken>>

/**
 * Obtém um novo access_token usando refresh_token, de forma serializada.
 * Se já existe um refresh em andamento para este refresh_token,
 * a nova requisição espera o resultado (fila de promessas).
 */
async function getRefreshedAccessToken(refreshToken) {
  // Se já existe um refresh em andamento para este token, espera
  if (refreshQueues.has(refreshToken)) {
    logSpotify('REFRESH', 'Fila detectada — aguardando refresh em andamento...');
    return refreshQueues.get(refreshToken);
  }

  // Cria uma nova promise de refresh e a coloca na fila
  const refreshPromise = (async () => {
    try {
      logSpotify('REFRESH', 'Iniciando refresh de access_token...');
      const result = await refreshAccessToken(refreshToken);
      logSpotify('REFRESH', '✅ Token renovado com sucesso');
      return result.access_token;
    } catch (err) {
      logSpotify('REFRESH', `❌ Falha no refresh: ${err.message}`);
      throw err;
    } finally {
      // Remove da fila quando terminar (sucesso ou falha)
      refreshQueues.delete(refreshToken);
    }
  })();

  refreshQueues.set(refreshToken, refreshPromise);
  return refreshPromise;
}

// ==================== OAUTH (USUÁRIO) ====================

function getAuthUrl(codeChallenge) {
  const scope = [
    'user-read-private',
    'user-read-email',
    'user-top-read',
    'user-read-recently-played',
    'playlist-modify-public',
    'playlist-modify-private',
  ].join(' ');

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: env.SPOTIFY_CLIENT_ID,
    scope,
    code_challenge_method: 'S256',
    code_challenge: codeChallenge,
    redirect_uri: env.SPOTIFY_REDIRECT_URI,
  });

  return `${SPOTIFY_ACCOUNTS}/authorize?${params.toString()}`;
}

async function exchangeCode(code, codeVerifier) {
  logSpotify('OAUTH', 'Trocando authorization_code por tokens...');

  const response = await fetch(`${SPOTIFY_ACCOUNTS}/api/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.SPOTIFY_CLIENT_ID,
      grant_type: 'authorization_code',
      code,
      redirect_uri: env.SPOTIFY_REDIRECT_URI,
      code_verifier: codeVerifier,
    }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    logSpotify('OAUTH', `❌ Falha: ${err.error_description || response.status}`);
    throw new Error(err.error_description || 'Erro ao trocar código do Spotify');
  }

  logSpotify('OAUTH', '✅ Tokens obtidos');
  return response.json();
}

async function refreshAccessToken(refreshToken) {
  logSpotify('REFRESH', 'Renovando access_token...');

  const response = await fetch(`${SPOTIFY_ACCOUNTS}/api/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.SPOTIFY_CLIENT_ID,
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    logSpotify('REFRESH', `❌ Falha: ${err.error_description || response.status}`);
    throw new Error(err.error_description || 'Erro ao renovar token do Spotify');
  }

  logSpotify('REFRESH', '✅ Token renovado');
  return response.json();
}

// ==================== API CALLS (USUÁRIO) ====================

/**
 * Delay global — quando atingimos429 com retry-after longo,
 * todas as requisições são pausadas temporariamente.
 */
let globalCooldownUntil = 0;

async function waitIfCooldown() {
  const now = Date.now();
  if (now < globalCooldownUntil) {
    const waitMs = globalCooldownUntil - now;
    logSpotify('USER_API', `Em cooldown — aguardando ${Math.round(waitMs / 1000)}s...`);
    await sleep(waitMs);
  }
}

/**
 * Faz uma requisição à API do Spotify (usuário logado) com:
 * - Refresh Token Lock (fila de renovação)
 * - Tratamento 429 com Retry-After
 * - Retry automático (máx 2 tentativas)
 * - Cooldown global para proteção contra quota excedida
 */
async function spotifyFetch(url, accessToken, refreshToken, onUpdateToken) {
  const fullUrl = url.startsWith('http') ? url : `${SPOTIFY_API}${url}`;
  const maxRetries = 2;

  // Espera cooldown global se estiver ativo
  await waitIfCooldown();

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    let response;

    try {
      response = await fetch(fullUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
    } catch (fetchErr) {
      // Erro de rede (timeout, DNS, etc.)
      logSpotify('USER_API', `Erro de rede: ${fetchErr.message}`);
      if (attempt < maxRetries) {
        await sleep(1000 * Math.pow(2, attempt));
        continue;
      }
      throw new Error(`Spotify API error: ${fetchErr.message}`);
    }

    // === SUCESSO ===
    if (response.ok) {
      return response.json();
    }

    // ===401 — TOKEN EXPIRADO ===
    if (response.status === 401 && refreshToken) {
      logSpotify('USER_API', 'Token expirado (401), renovando via fila...');

      // Usa a fila de renovação — múltiplas chamadas esperam o mesmo refresh
      try {
        accessToken = await getRefreshedAccessToken(refreshToken);
      } catch (refreshErr) {
        logSpotify('USER_API', `❌ Refresh falhou: ${refreshErr.message}`);
        throw new Error('Sessão do Spotify expirada. Reconecte sua conta.');
      }

      // Atualiza o token no banco se houver callback
      if (onUpdateToken) {
        try {
          await onUpdateToken(accessToken);
        } catch (updateErr) {
          logSpotify('USER_API', `Aviso: falha ao atualizar token no banco: ${updateErr.message}`);
          // Não lança erro — o token novo ainda é válido
        }
      }

      // Retry com o novo token
      continue;
    }

    // ===429 — RATE LIMIT ===
    if (response.status === 429) {
      const retryAfterHeader = response.headers.get('retry-after');
      const retrySeconds = retryAfterHeader ? parseInt(retryAfterHeader, 10) : 0;

      // Se retry-after é longo (>5min), entra em cooldown global
      if (retrySeconds > 300) {
        const cooldownMs = retrySeconds * 1000;
        globalCooldownUntil = Date.now() + cooldownMs;
        const hours = Math.round(retrySeconds / 3600 * 10) / 10;
        logSpotify('429', `Rate limit longo (${hours}h). Cooldown global ativado.`);
        throw new Error('Spotify em manutenção. Tente novamente mais tarde.');
      }

      // Retry com backoff exponencial
      const delay = Math.max(retrySeconds * 1000, 1000 * Math.pow(2, attempt));
      logSpotify('429', `Rate limit (tentativa ${attempt + 1}/${maxRetries + 1}). Aguardando ${Math.round(delay / 1000)}s...`);
      await sleep(delay);
      continue;
    }

    // === OUTROS ERROS ===
    const errorBody = await response.json().catch(() => ({}));
    const errMsg = errorBody.error?.message || `HTTP ${response.status}`;
    logSpotify('USER_API', `Erro ${response.status}: ${errMsg}`);
    throw new Error(`Spotify API error: ${response.status}`);
  }

  logSpotify('USER_API', 'Todas as tentativas de retry falharam.');
  throw new Error('Spotify temporariamente indisponível.');
}

async function getUserProfile(accessToken, refreshToken, onUpdateToken) {
  return spotifyFetch('/me', accessToken, refreshToken, onUpdateToken);
}

// ==================== RECOMMENDATIONS ====================

async function getRecommendations(seedTrackIds, accessToken, refreshToken, onUpdateToken) {
  const seeds = seedTrackIds.slice(0, 5).join(',');
  // Parâmetros aleatórios para variedade a cada chamada
  const targetEnergy = (Math.random() * 0.4 + 0.3).toFixed(2); // 0.3 - 0.7
  const targetTempo = Math.floor(Math.random() * 60 + 80); // 80 - 140 BPM
  const targetPopularity = Math.floor(Math.random() * 40 + 30); // 30 - 70
  return spotifyFetch(
    `/recommendations?seed_tracks=${seeds}&limit=50&market=BR&target_energy=${targetEnergy}&target_tempo=${targetTempo}&target_popularity=${targetPopularity}`,
    accessToken,
    refreshToken,
    onUpdateToken
  );
}

// ==================== SEARCH (COM DATA CACHE) ====================

/**
 * Busca faixas do Spotify com cache em memória.
 * Se a query já foi buscada nos últimos 5min, retorna do cache.
 */
async function searchTracks(query, limit = 20) {
  const cacheKey = `search:${query}:${limit}`;
  const cached = dataCache.get(cacheKey);
  if (cached) {
    logSpotify('SEARCH', `Cache HIT para "${query}" (${cached.length} resultados)`);
    return cached;
  }

  const token = await getClientAccessToken();

  const params = new URLSearchParams({
    q: query,
    type: 'track',
    limit: limit.toString(),
    market: 'BR',
  });

  const response = await spotifyApiFetch(`/search?${params}`, token);

  if (response === null) {
    logSpotify('SEARCH', `Cache MISS + Spotify indisponível para "${query}"`);
    return [];
  }

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    logSpotify('SEARCH', `Erro ${response.status}: ${body.error?.message || 'unknown'}`);
    return [];
  }

  const data = await response.json();
  const tracks = data.tracks.items.map(formatTrack);

  // Salva no cache
  dataCache.set(cacheKey, tracks);
  logSpotify('SEARCH', `Cache SET "${query}" (${tracks.length} resultados, TTL 5min)`);

  return tracks;
}

// ==================== GET TRACK (COM DATA CACHE) ====================

/**
 * Busca detalhes de uma faixa com cache em memória.
 * Faixas específicas mudam raramente — cache de 30 minutos.
 */
async function getTrack(trackId) {
  const cacheKey = `track:${trackId}`;
  const cached = dataCache.get(cacheKey);
  if (cached) {
    logSpotify('TRACK', `Cache HIT para track ${trackId}`);
    return cached;
  }

  const token = await getClientAccessToken();
  const response = await spotifyApiFetch(`/tracks/${trackId}?market=BR`, token);

  if (response === null) {
    return { spotifyId: trackId, title: '', artist: '', cover: null, previewUrl: null, genres: [] };
  }

  if (!response.ok) {
    return { spotifyId: trackId, title: '', artist: '', cover: null, previewUrl: null, genres: [] };
  }

  const data = await response.json();
  const track = formatTrack(data);

  // Infere gêneros a partir dos metadados da faixa.
  // O Client Credentials do Spotify não expõe genres diretamente,
  // então usamos o nome do álbum + artista para classificar.
  track.genres = inferGenres(data);

  // Cache de 30 minutos para faixas específicas
  dataCache.set(cacheKey, track, 30 * 60 * 1000);
  logSpotify('TRACK', `Cache SET track ${trackId} (TTL 30min)`);

  return track;
}

// ==================== TRENDS (COM CACHE DEDICADO) ====================

async function getGlobalTopTracks(limit = 50) {
  const cacheKey = `trends:global:${limit}`;
  const cached = trendsCache.get(cacheKey);
  if (cached) {
    logSpotify('TRENDS', `Cache HIT (${cached.length} tracks)`);
    return cached;
  }

  const queries = [
    'year:2024-2026',
    'genre:pop year:2024-2026',
    'genre:hip-hop year:2024-2026',
    'genre:latin year:2024-2026',
    'genre:rock year:2024-2026',
    'genre:r&b year:2024-2026',
  ];

  const batchSize = Math.ceil(limit / queries.length);
  const results = await Promise.all(
    queries.map((q) => searchTracks(q, batchSize))
  );

  const seen = new Set();
  const unique = [];
  for (const tracks of results) {
    for (const track of tracks) {
      if (!seen.has(track.spotifyId)) {
        seen.add(track.spotifyId);
        unique.push(track);
      }
    }
  }

  const finalTracks = unique.slice(0, limit);
  trendsCache.set(cacheKey, finalTracks);
  logSpotify('TRENDS', `Cache SET (${finalTracks.length} tracks, TTL 15min)`);

  return finalTracks;
}

async function getViralTracks(limit = 50) {
  const cacheKey = `trends:viral:${limit}`;
  const cached = trendsCache.get(cacheKey);
  if (cached) {
    logSpotify('VIRAL', `Cache HIT (${cached.length} tracks)`);
    return cached;
  }

  const queries = [
    'viral 2024',
    'trending hit 2024',
    'viral tiktok 2024',
    'top hit 2025',
    'viral pop 2024',
    'trending now',
  ];

  const batchSize = Math.ceil(limit / queries.length);
  const results = await Promise.all(
    queries.map((q) => searchTracks(q, batchSize))
  );

  const seen = new Set();
  const unique = [];
  for (const tracks of results) {
    for (const track of tracks) {
      if (!seen.has(track.spotifyId)) {
        seen.add(track.spotifyId);
        unique.push(track);
      }
    }
  }

  const finalTracks = unique.slice(0, limit);
  trendsCache.set(cacheKey, finalTracks);
  logSpotify('VIRAL', `Cache SET (${finalTracks.length} tracks, TTL 15min)`);

  return finalTracks;
}

// ==================== USER HISTORY ====================

async function getUserRecentlyPlayed(accessToken, refreshToken, onUpdateToken) {
  const data = await spotifyFetch(
    '/me/player/recently-played?limit=50',
    accessToken,
    refreshToken,
    onUpdateToken
  );
  return data.items.map((item) => formatTrack(item.track));
}

async function getUserTopTracks(accessToken, refreshToken, onUpdateToken, timeRange = 'short_term') {
  const data = await spotifyFetch(
    `/me/top/tracks?limit=50&time_range=${timeRange}`,
    accessToken,
    refreshToken,
    onUpdateToken
  );
  return data.items.map(formatTrack);
}

// ==================== UTILS ====================

// ==================== GÊNEROS INFERIDOS ====================

// Palavras-chave mapeadas para gêneros (ordenadas do mais específico ao mais genérico)
const GENRE_KEYWORDS = {
  // Português
  'sertanejo': 'Sertanejo', 'pagode': 'Pagode', 'mpb': 'MPB', 'bossa nova': 'Bossa Nova',
  'forró': 'Forró', 'axé': 'Axé', 'samba': 'Samba', 'brega': 'Brega',
  'forro': 'Forró', 'piseiro': 'Piseiro', 'arretada': 'Forró', 'sertanejo universitário': 'Sertanejo',
  'funk brasileiro': 'Funk', 'funk carioca': 'Funk', 'baile funk': 'Funk',
  // Inglês / Universal
  'hip hop': 'Hip-Hop', 'hip-hop': 'Hip-Hop', 'trap': 'Trap',
  'r&b/soul': 'R&B', 'r&b': 'R&B', 'neo soul': 'Neo Soul', 'soul': 'Soul',
  'lo-fi': 'Lo-Fi', 'lofi': 'Lo-Fi', 'lofi beats': 'Lo-Fi',
  'k-pop': 'K-Pop', 'kpop': 'K-Pop', 'j-pop': 'J-Pop',
  'latin pop': 'Latin Pop', 'reggaeton': 'Reggaeton', 'bachata': 'Bachata',
  'afrobeats': 'Afrobeats', 'afro pop': 'Afrobeats', 'amapiano': 'Amapiano',
  'synthwave': 'Synthwave', 'synth pop': 'Synth Pop', 'new wave': 'New Wave',
  'indie folk': 'Indie Folk', 'folk': 'Folk', 'acoustic': 'Acoustic', 'unplugged': 'Acoustic',
  'edm': 'EDM', 'house': 'House', 'techno': 'Techno', 'electronic': 'Electronic',
  'drill': 'Drill', 'grime': 'Grime',
  'gospel': 'Gospel', 'worship': 'Gospel', 'ccm': 'Gospel',
  'country': 'Country', 'blues': 'Blues', 'jazz': 'Jazz', 'swing': 'Jazz',
  'classical': 'Classical', 'opera': 'Classical',
  'metal': 'Metal', 'death metal': 'Metal', 'heavy metal': 'Metal', 'punk rock': 'Punk',
  'reggae': 'Reggae', 'ska': 'Ska', 'dancehall': 'Dancehall',
  'pop': 'Pop', 'rock': 'Rock', 'rap': 'Rap', 'indie': 'Indie',
  'alternative': 'Alternative', 'disco': 'Disco', 'dance': 'Dance', 'funk': 'Funk',
  // Álbuns / séries conhecidas
  'after hours': 'Synthwave', 'starboy': 'R&B', 'beauty behind the madness': 'R&B',
  'midnights': 'Pop', 'folklore': 'Indie Folk', 'evermore': 'Indie Folk',
  'future nostalgia': 'Disco Pop', 'radical optimism': 'Dance Pop',
  'divide': 'Pop', '÷': 'Pop', 'x': 'Pop', '+': 'Pop',
  'donda': 'Hip-Hop', '-certified lover boy': 'Hip-Hop', 'scorpion': 'Hip-Hop',
  'positions': 'Pop', 'thank u next': 'Pop', 'sweetener': 'Pop',
  'dangerous woman': 'Pop', 'my everything': 'Pop',
  '25': 'Pop', '21': 'Pop', '19': 'Pop', '30': 'Pop',
  'happier than ever': 'Alternative', 'dont smile at me': 'Alternative',
  'sour': 'Alternative', 'guts': 'Alternative',
  'brutal': 'Alternative', 'deja vu': 'Alternative',
};

/**
 * Infere gêneros musicais a partir dos metadados da faixa.
 * Verifica nome do álbum, nome do artista e título da faixa.
 * Retorna array de strings com até 3 gêneros.
 */
function inferGenres(trackData) {
  const searchIn = [
    trackData.album?.name || '',
    trackData.artists?.map(a => a.name).join(' ') || '',
    trackData.name || '',
  ].join(' ').toLowerCase();

  const found = [];
  const seen = new Set();

  for (const [keyword, genre] of Object.entries(GENRE_KEYWORDS)) {
    if (searchIn.includes(keyword) && !seen.has(genre)) {
      found.push(genre);
      seen.add(genre);
    }
    if (found.length >= 3) break;
  }

  return found;
}

function formatTrack(track) {
  return {
    spotifyId: track.id,
    title: track.name,
    artist: track.artists?.map((a) => a.name).join(', ') || 'Desconhecido',
    album: track.album?.name || '',
    cover: track.album?.images?.[0]?.url || null,
    durationMs: track.duration_ms || 0,
    previewUrl: track.preview_url || null,
    externalUrl: track.external_urls?.spotify || null,
    genres: track.genres || [],
  };
}

/**
 * Retorna estatísticas do cache (para debug).
 */
function getCacheStats() {
  return {
    data: dataCache.stats(),
    trends: trendsCache.stats(),
  };
}

module.exports = {
  getClientAccessToken,
  getRefreshedAccessToken,
  getAuthUrl,
  exchangeCode,
  refreshAccessToken,
  getUserProfile,
  getRecommendations,
  searchTracks,
  getTrack,
  getGlobalTopTracks,
  getUserRecentlyPlayed,
  getUserTopTracks,
  getViralTracks,
  formatTrack,
  getCacheStats,
};
