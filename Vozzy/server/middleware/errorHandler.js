// ============================================
// VOZZY - Handler Global de Erros
// ============================================
function errorHandler(err, req, res, _next) {
  console.error('🔥 Erro:', err.message);

  if (process.env.NODE_ENV === 'development') {
    console.error(err.stack);
  }

  // Erro do Prisma
  if (err.code === 'P2002') {
    const field = err.meta?.target?.[0] || 'campo';
    return res.status(409).json({
      error: `Já existe um registro com este ${field}.`,
    });
  }

  if (err.code === 'P2025') {
    return res.status(404).json({ error: 'Registro não encontrado.' });
  }

  // Erro JWT
  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({ error: 'Token inválido.' });
  }

  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({ error: 'Token expirado.' });
  }

  // Erro genérico
  const statusCode = err.statusCode || 500;
  const message =
    process.env.NODE_ENV === 'production'
      ? 'Erro interno do servidor.'
      : err.message;

  res.status(statusCode).json({ error: message });
}

module.exports = errorHandler;
