// ============================================
// VOZZY - Controller de Autenticação
// ============================================
const bcrypt = require('bcryptjs');
const prisma = require('../config/database');
const spotifyService = require('../services/spotifyService');
const tokenService = require('../services/tokenService');

const SALT_ROUNDS = 12;

// ==================== CADASTRO ====================

async function register(req, res, next) {
  try {
    const { username, email, password, displayName } = req.body;

    if (!username || !email || !password) {
      return res.status(400).json({ error: 'Nome, e-mail e senha são obrigatórios.' });
    }

    // Validação do @username: apenas letras, números e underscore, 3-20 chars
    const cleanUsername = username.toLowerCase().trim().replace(/^@/, '');
    if (!/^[a-z0-9_]{3,20}$/.test(cleanUsername)) {
      return res.status(400).json({
        error: 'O @username deve ter entre 3 e 20 caracteres (letras, números e _).',
      });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'A senha deve ter no mínimo 6 caracteres.' });
    }

    // Validação do email (formato básico)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.toLowerCase().trim())) {
      return res.status(400).json({ error: 'E-mail inválido.' });
    }

    // Validação do displayName
    const cleanDisplayName = displayName?.trim();
    if (cleanDisplayName && cleanDisplayName.length > 50) {
      return res.status(400).json({ error: 'O nome de exibição deve ter no máximo 50 caracteres.' });
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    const user = await prisma.user.create({
      data: {
        username: cleanUsername,
        email: email.toLowerCase().trim(),
        passwordHash,
        displayName: cleanDisplayName || cleanUsername,
      },
      select: { id: true, username: true, displayName: true, email: true, createdAt: true },
    });

    const token = tokenService.generateToken(user);
    tokenService.sendTokenCookie(res, token);

    // Token enviado APENAS via cookie httpOnly (não no body para prevenir XSS)
    res.status(201).json({ user });
  } catch (err) {
    if (err.code === 'P2002') {
      const field = err.meta?.target?.[0] === 'email' ? 'e-mail' : 'nome de usuário';
      return res.status(409).json({ error: `Este ${field} já está em uso.` });
    }
    next(err);
  }
}

// ==================== LOGIN ====================

async function login(req, res, next) {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'E-mail e senha são obrigatórios.' });
    }

    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
      select: { id: true, username: true, displayName: true, email: true, passwordHash: true },
    });

    if (!user) {
      return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
    }

    const validPassword = await bcrypt.compare(password, user.passwordHash);
    if (!validPassword) {
      return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
    }

    const token = tokenService.generateToken(user);
    tokenService.sendTokenCookie(res, token);

    // Token enviado APENAS via cookie httpOnly (não no body para prevenir XSS)
    res.json({
      user: { id: user.id, username: user.username, displayName: user.displayName || user.username, email: user.email },
    });
  } catch (err) {
    next(err);
  }
}

// ==================== LOGOUT ====================

function logout(req, res) {
  tokenService.clearTokenCookie(res);
  res.json({ message: 'Logout realizado com sucesso.' });
}

// ==================== PERFIL ATUAL ====================

async function me(req, res, next) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        username: true,
        displayName: true,
        email: true,
        profileImage: true,
        bannerImage: true,
        bio: true,
        spotifyId: true,
        createdAt: true,
        _count: {
          select: { reviews: true, followers: true, following: true },
        },
      },
    });

    if (!user) {
      return res.status(404).json({ error: 'Usuário não encontrado.' });
    }

    res.json({ user });
  } catch (err) {
    next(err);
  }
}

// ==================== SPOTIFY OAUTH ====================

/**
 * GET /api/auth/spotify
 * Redireciona o usuário para a página de consentimento do Spotify.
 */
function spotifyAuth(req, res, next) {
  try {
    const { codeVerifier, codeChallenge } = req.query;

    if (!codeChallenge) {
      return res.status(400).json({ error: 'codeChallenge é obrigatório.' });
    }

    // Salva codeVerifier temporariamente via cookie (curta duração)
    if (codeVerifier) {
      res.cookie('spotify_cv', codeVerifier, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        maxAge: 10 * 60 * 1000, // 10 minutos
        sameSite: 'lax',
      });
    }

    const authUrl = spotifyService.getAuthUrl(codeChallenge);
    res.json({ authUrl });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/auth/spotify/callback
 * Callback do Spotify — troca code por tokens e salva no banco.
 * Redireciona para o front-end com status.
 */
async function spotifyCallback(req, res, next) {
  try {
    const { code } = req.query;
    const codeVerifier = req.cookies?.spotify_cv;

    if (!code || !codeVerifier) {
      return res.redirect('/cadastro.html?spotify=error&reason=missing_params');
    }

    // Troca o código por tokens
    const tokens = await spotifyService.exchangeCode(code, codeVerifier);

    // Busca perfil do Spotify
    const spotifyProfile = await spotifyService.getUserProfile(
      tokens.access_token,
      null,
      null
    );

    // Limpa cookie temporário
    res.clearCookie('spotify_cv');

    // Verifica se o usuário está logado (session cookie)
    const sessionToken = req.cookies?.token;
    let loggedInUser = null;
    if (sessionToken) {
      const tokenService = require('../services/tokenService');
      loggedInUser = tokenService.verifyToken(sessionToken);
    }

    if (loggedInUser) {
      // Usuário logado — vincula o Spotify diretamente
      await prisma.user.update({
        where: { id: loggedInUser.id },
        data: {
          spotifyId: spotifyProfile.id,
          spotifyRefreshToken: tokens.refresh_token,
          profileImage: spotifyProfile.images?.[0]?.url || null,
        },
      });

      return res.redirect('/index.html?spotify=linked');
    }

    // Usuário não logado — redireciona para cadastro com dados do Spotify
    const params = new URLSearchParams({
      spotify: 'success',
      spotify_name: spotifyProfile.display_name || '',
      spotify_id: spotifyProfile.id || '',
      needs_account: 'true',
    });

    res.redirect(`/cadastro.html?${params.toString()}`);
  } catch (err) {
    res.redirect('/cadastro.html?spotify=error&reason=exchange_failed');
  }
}

/**
 * POST /api/auth/spotify/link
 * Vincula o Spotify ao usuário logado (após cadastro/login).
 */
async function linkSpotify(req, res, next) {
  try {
    const { code, codeVerifier } = req.body;

    if (!code || !codeVerifier) {
      return res.status(400).json({ error: 'code e codeVerifier são obrigatórios.' });
    }

    const tokens = await spotifyService.exchangeCode(code, codeVerifier);
    const spotifyProfile = await spotifyService.getUserProfile(
      tokens.access_token,
      null,
      null
    );

    await prisma.user.update({
      where: { id: req.user.id },
      data: {
        spotifyId: spotifyProfile.id,
        spotifyRefreshToken: tokens.refresh_token,
        profileImage: spotifyProfile.images?.[0]?.url || null,
      },
    });

    res.json({
      message: 'Spotify vinculado com sucesso!',
      spotifyName: spotifyProfile.display_name,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/spotify/unlink
 * Desvincula a conta Spotify do usuário logado.
 */
async function unlinkSpotify(req, res, next) {
  try {
    await prisma.user.update({
      where: { id: req.user.id },
      data: {
        spotifyId: null,
        spotifyRefreshToken: null,
      },
    });

    res.json({ message: 'Spotify desvinculado com sucesso.' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  register,
  login,
  logout,
  me,
  spotifyAuth,
  spotifyCallback,
  linkSpotify,
  unlinkSpotify,
};
