/**
 * Central error-handling middleware.
 * Must be registered AFTER all routes (4 arguments).
 */
function errorHandler(err, req, res, next) {
  console.error('Server error:', err);

  const status = err.status || err.statusCode || 500;
  const message = err.message || 'Internal server error';

  res.status(status).json({ error: message });
}

/**
 * 404 handler — catches any request that didn't match a route.
 */
function notFound(req, res) {
  res.status(404).json({ error: `Cannot ${req.method} ${req.originalUrl}` });
}

module.exports = { errorHandler, notFound };
