// ============================================
// VOZZY - Middleware de Autenticação JWT
// ============================================
const jwt = require('jsonwebtoken');
const env = require('../config/env');

/**
 * Middleware que exige autenticação.
 * Extrai o token do cookie 'token' ou do header 'Authorization: Bearer <token>'.
 * Decodifica e anexa o payload ao req.user.
 */
function requireAuth(req, res, next) {
  const token =
    req.cookies?.token ||
    req.headers.authorization?.replace('Bearer ', '');

  if (!token) {
    return res.status(401).json({ error: 'Autenticação necessária.' });
  }

  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    req.user = payload; // { id, username, email }
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Token inválido ou expirado.' });
  }
}

/**
 * Middleware opcional — popula req.user se houver token válido,
 * mas não bloqueia a requisição.
 */
function optionalAuth(req, res, next) {
  const token =
    req.cookies?.token ||
    req.headers.authorization?.replace('Bearer ', '');

  if (token) {
    try {
      const payload = jwt.verify(token, env.JWT_SECRET);
      req.user = payload;
    } catch {
      // Token inválido, segue sem usuário
    }
  }

  next();
}

module.exports = { requireAuth, optionalAuth };
