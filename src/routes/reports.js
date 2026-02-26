const express = require('express');
const router = express.Router();
const { generateReport, getDashboard } = require('../controllers/reportController');
const { protect, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { reportQueryValidator } = require('../validators');

/**
 * @swagger
 * /api/reports:
 *   get:
 *     summary: Generate admin reports with dynamic filtering
 *     tags: [Reports]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: period
 *         schema:
 *           type: string
 *           enum: [daily, weekly, monthly, custom]
 *           default: monthly
 *         description: Time period for report
 *       - in: query
 *         name: startDate
 *         schema:
 *           type: string
 *           format: date
 *         description: Required when period=custom (ISO 8601)
 *       - in: query
 *         name: endDate
 *         schema:
 *           type: string
 *           format: date
 *         description: Required when period=custom (ISO 8601)
 *     responses:
 *       200:
 *         description: Report data
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 report:
 *                   type: object
 *                   properties:
 *                     meta:
 *                       type: object
 *                       properties:
 *                         generatedAt: { type: string }
 *                         period: { type: string }
 *                         dateRange:
 *                           type: object
 *                           properties:
 *                             from: { type: string }
 *                             to: { type: string }
 *                     summary:
 *                       type: object
 *                       properties:
 *                         totalTickets: { type: integer }
 *                         open: { type: integer }
 *                         in_progress: { type: integer }
 *                         resolved: { type: integer }
 *                         closed: { type: integer }
 *                         resolutionRate: { type: string }
 *                         averageResolutionTime: { type: string }
 *                     ticketsByStatus: { type: array }
 *                     ticketsByPriority: { type: array }
 *                     ticketsByCategory: { type: array }
 *                     agentPerformance: { type: array }
 *                     dailyTrend: { type: array }
 */
router.get('/', protect, authorize('admin'), reportQueryValidator, validate, generateReport);

/**
 * @swagger
 * /api/reports/dashboard:
 *   get:
 *     summary: Get quick dashboard stats
 *     tags: [Reports]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Dashboard stats
 */
router.get('/dashboard', protect, authorize('admin', 'agent'), getDashboard);

module.exports = router;
