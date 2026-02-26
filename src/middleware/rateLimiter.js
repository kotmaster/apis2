const rateLimit = require('express-rate-limit');

// Passthrough middleware for test environment
const noLimit = (req, res, next) => next();

const rateLimiter = process.env.NODE_ENV === 'test' ? noLimit : rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX) || 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many requests from this IP. Please try again later.',
  },
});

const authRateLimiter = process.env.NODE_ENV === 'test' ? noLimit : rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: {
    success: false,
    message: 'Too many authentication attempts. Please try again in 15 minutes.',
  },
});

module.exports = rateLimiter;
module.exports.authRateLimiter = authRateLimiter;
