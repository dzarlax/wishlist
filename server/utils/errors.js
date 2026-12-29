// Express 4 does not catch rejections from async handlers, and an unhandled
// rejection terminates the process. Wrap every route/middleware on this app so
// that a rejected handler always reaches the error middleware.
const METHODS = ['get', 'post', 'put', 'patch', 'delete', 'use'];

function wrapHandler(handler) {
  if (Array.isArray(handler)) return handler.map(wrapHandler);
  // Leave paths, sub-apps/routers and error middleware (4 arguments) untouched.
  if (typeof handler !== 'function' || handler.length > 3 || handler.handle) return handler;
  return function asyncSafe(req, res, next) {
    const result = handler(req, res, next);
    if (result && typeof result.catch === 'function') result.catch(next);
  };
}

function withAsyncErrors(app) {
  for (const method of METHODS) {
    const original = app[method].bind(app);
    app[method] = (...args) => original(...args.map(wrapHandler));
  }
  return app;
}

// PostgreSQL SQLSTATEs caused by the submitted values, not by the server.
const PG_BAD_INPUT = new Set(['22001', '22003', '22007', '22021', '22P02', '22P05', '23502', '23514']);

/** Map a database error to a client error response, or null when it is a server fault. */
function databaseClientError(error) {
  const message = String(error?.message || '');
  if (error?.code === '23505' || message.startsWith('UNIQUE constraint failed')) {
    return { status: 409, body: { error: 'Already exists', code: 'ALREADY_EXISTS' } };
  }
  if (PG_BAD_INPUT.has(error?.code) || /^(NOT NULL|CHECK) constraint failed/.test(message)) {
    return { status: 400, body: { error: 'Invalid request data', code: 'VALIDATION_FAILED' } };
  }
  return null;
}

module.exports = { withAsyncErrors, databaseClientError };
