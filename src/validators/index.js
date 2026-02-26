const { body, query, param } = require('express-validator');

// --- Auth Validators ---
const registerValidator = [
  body('name')
    .trim()
    .notEmpty().withMessage('Name is required')
    .isLength({ min: 2, max: 50 }).withMessage('Name must be between 2 and 50 characters'),
  body('email')
    .trim()
    .notEmpty().withMessage('Email is required')
    .isEmail().withMessage('Please provide a valid email')
    .normalizeEmail(),
  body('password')
    .notEmpty().withMessage('Password is required')
    .isLength({ min: 8 }).withMessage('Password must be at least 8 characters')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/).withMessage('Password must contain at least one uppercase letter, one lowercase letter, and one number'),
  body('role')
    .optional()
    .isIn(['admin', 'agent', 'customer']).withMessage('Role must be admin, agent, or customer'),
];

const loginValidator = [
  body('email').trim().notEmpty().withMessage('Email is required').isEmail().withMessage('Invalid email format').normalizeEmail(),
  body('password').notEmpty().withMessage('Password is required'),
];

// --- User Validators ---
const updateProfileValidator = [
  body('name')
    .optional()
    .trim()
    .isLength({ min: 2, max: 50 }).withMessage('Name must be between 2 and 50 characters'),
  body('department')
    .optional()
    .trim()
    .isLength({ max: 100 }).withMessage('Department cannot exceed 100 characters'),
];

const updatePasswordValidator = [
  body('currentPassword').notEmpty().withMessage('Current password is required'),
  body('newPassword')
    .notEmpty().withMessage('New password is required')
    .isLength({ min: 8 }).withMessage('New password must be at least 8 characters')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/).withMessage('Password must contain uppercase, lowercase, and number'),
];

// --- Ticket Validators ---
const createTicketValidator = [
  body('title')
    .trim()
    .notEmpty().withMessage('Ticket title is required')
    .isLength({ min: 5, max: 150 }).withMessage('Title must be between 5 and 150 characters'),
  body('description')
    .trim()
    .notEmpty().withMessage('Description is required')
    .isLength({ max: 5000 }).withMessage('Description cannot exceed 5000 characters'),
  body('priority')
    .optional()
    .isIn(['low', 'medium', 'high', 'urgent']).withMessage('Priority must be low, medium, high, or urgent'),
  body('category')
    .optional()
    .trim()
    .isLength({ max: 50 }).withMessage('Category cannot exceed 50 characters'),
  body('tags')
    .optional()
    .isArray().withMessage('Tags must be an array'),
];

const updateTicketValidator = [
  body('title')
    .optional()
    .trim()
    .isLength({ min: 5, max: 150 }).withMessage('Title must be between 5 and 150 characters'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 5000 }).withMessage('Description cannot exceed 5000 characters'),
  body('status')
    .optional()
    .isIn(['open', 'in_progress', 'resolved', 'closed']).withMessage('Invalid status value'),
  body('priority')
    .optional()
    .isIn(['low', 'medium', 'high', 'urgent']).withMessage('Invalid priority value'),
  body('assignedTo')
    .optional()
    .isMongoId().withMessage('Invalid agent ID'),
];

const addCommentValidator = [
  body('message')
    .trim()
    .notEmpty().withMessage('Comment message is required')
    .isLength({ max: 2000 }).withMessage('Comment cannot exceed 2000 characters'),
  body('isInternal')
    .optional()
    .isBoolean().withMessage('isInternal must be a boolean'),
];

// --- Report Validators ---
const reportQueryValidator = [
  query('period')
    .optional()
    .isIn(['daily', 'weekly', 'monthly', 'custom']).withMessage('Period must be daily, weekly, monthly, or custom'),
  query('startDate')
    .optional()
    .isISO8601().withMessage('startDate must be a valid date (ISO 8601)'),
  query('endDate')
    .optional()
    .isISO8601().withMessage('endDate must be a valid date (ISO 8601)'),
];

module.exports = {
  registerValidator,
  loginValidator,
  updateProfileValidator,
  updatePasswordValidator,
  createTicketValidator,
  updateTicketValidator,
  addCommentValidator,
  reportQueryValidator,
};
