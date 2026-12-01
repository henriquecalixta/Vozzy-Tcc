// ============================================
// VOZZY - Serviço de Tokens JWT
// ============================================
const jwt = require('jsonwebtoken');
const env = require('../config/env');

const TOKEN_EXPIRY = '7d';
const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 dias
  path: '/',
};

/**
 * Gera um JWT para o usuário autenticado.
 * @param {object} user - { id, username, email }
 * @returns {string} token JWT assinado
 */
function generateToken(user) {
  return jwt.sign(
    { id: user.id, username: user.username, email: user.email },
    env.JWT_SECRET,
    { expiresIn: TOKEN_EXPIRY }
  );
}

/**
 * Verifica e decodifica um token JWT.
 * @param {string} token
 * @returns {object|null} payload decodificado ou null
 */
function verifyToken(token) {
  try {
    return jwt.verify(token, env.JWT_SECRET);
  } catch {
    return null;
  }
}

/**
 * Envia o token como cookie httpOnly na resposta.
 */
function sendTokenCookie(res, token) {
  res.cookie('token', token, COOKIE_OPTIONS);
}

/**
 * Limpa o cookie de token (logout).
 */
function clearTokenCookie(res) {
  res.clearCookie('token', { ...COOKIE_OPTIONS, maxAge: 0 });
}

module.exports = {
  generateToken,
  verifyToken,
  sendTokenCookie,
  clearTokenCookie,
  COOKIE_OPTIONS,
};
