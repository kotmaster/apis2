const Ticket = require('../models/Ticket');
const User = require('../models/User');

/**
 * Get date range based on period
 */
const getDateRange = (period, startDate, endDate) => {
  const now = new Date();
  let start, end;

  switch (period) {
    case 'daily':
      start = new Date(now.setHours(0, 0, 0, 0));
      end = new Date();
      break;
    case 'weekly':
      start = new Date(now);
      start.setDate(now.getDate() - 7);
      end = new Date();
      break;
    case 'monthly':
      start = new Date(now);
      start.setMonth(now.getMonth() - 1);
      end = new Date();
      break;
    case 'custom':
      if (!startDate || !endDate) throw new Error('startDate and endDate required for custom period.');
      start = new Date(startDate);
      end = new Date(endDate);
      if (isNaN(start) || isNaN(end)) throw new Error('Invalid date format.');
      if (start > end) throw new Error('startDate must be before endDate.');
      end.setHours(23, 59, 59, 999);
      break;
    default: // all time
      start = new Date(0);
      end = new Date();
  }
  return { start, end };
};

/**
 * @desc    Generate admin reports
 * @route   GET /api/reports
 * @access  Private/Admin
 */
const generateReport = async (req, res, next) => {
  try {
    const { period = 'monthly', startDate, endDate } = req.query;
    const { start, end } = getDateRange(period, startDate, endDate);
    const dateFilter = { createdAt: { $gte: start, $lte: end } };

    const [
      totalTickets,
      ticketsByStatus,
      ticketsByPriority,
      resolvedTickets,
      avgResolutionTime,
      ticketsByCategory,
      agentPerformance,
      dailyTrend,
      totalUsers,
    ] = await Promise.all([
      // Total tickets in period
      Ticket.countDocuments(dateFilter),

      // Tickets by status
      Ticket.aggregate([
        { $match: dateFilter },
        { $group: { _id: '$status', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),

      // Tickets by priority
      Ticket.aggregate([
        { $match: dateFilter },
        { $group: { _id: '$priority', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),

      // Resolved tickets count
      Ticket.countDocuments({ ...dateFilter, status: 'resolved' }),

      // Average resolution time
      Ticket.aggregate([
        { $match: { ...dateFilter, resolutionTimeMinutes: { $exists: true, $ne: null } } },
        { $group: { _id: null, avgMinutes: { $avg: '$resolutionTimeMinutes' }, count: { $sum: 1 } } },
      ]),

      // Tickets by category (top 10)
      Ticket.aggregate([
        { $match: dateFilter },
        { $group: { _id: '$category', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 },
      ]),

      // Agent performance
      Ticket.aggregate([
        { $match: { ...dateFilter, assignedTo: { $exists: true, $ne: null } } },
        {
          $group: {
            _id: '$assignedTo',
            totalAssigned: { $sum: 1 },
            resolved: { $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] } },
            avgResolutionTime: { $avg: '$resolutionTimeMinutes' },
          },
        },
        {
          $lookup: {
            from: 'users',
            localField: '_id',
            foreignField: '_id',
            as: 'agent',
          },
        },
        { $unwind: '$agent' },
        {
          $project: {
            agentId: '$_id',
            agentName: '$agent.name',
            agentEmail: '$agent.email',
            totalAssigned: 1,
            resolved: 1,
            resolutionRate: {
              $cond: [{ $eq: ['$totalAssigned', 0] }, 0, { $divide: ['$resolved', '$totalAssigned'] }],
            },
            avgResolutionTimeMinutes: { $round: ['$avgResolutionTime', 0] },
          },
        },
        { $sort: { resolved: -1 } },
      ]),

      // Daily ticket trend (last 30 days within range)
      Ticket.aggregate([
        { $match: dateFilter },
        {
          $group: {
            _id: {
              year: { $year: '$createdAt' },
              month: { $month: '$createdAt' },
              day: { $dayOfMonth: '$createdAt' },
            },
            count: { $sum: 1 },
            resolved: { $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] } },
          },
        },
        {
          $project: {
            _id: 0,
            date: {
              $dateFromParts: { year: '$_id.year', month: '$_id.month', day: '$_id.day' },
            },
            count: 1,
            resolved: 1,
          },
        },
        { $sort: { date: 1 } },
      ]),

      // Total users
      User.countDocuments(),
    ]);

    // Format results
    const statusMap = {};
    ticketsByStatus.forEach((s) => { statusMap[s._id] = s.count; });

    const resolutionData = avgResolutionTime[0] || { avgMinutes: 0, count: 0 };
    const avgHours = Math.round((resolutionData.avgMinutes || 0) / 60);
    const avgMins = Math.round((resolutionData.avgMinutes || 0) % 60);

    res.status(200).json({
      success: true,
      report: {
        meta: {
          generatedAt: new Date().toISOString(),
          period,
          dateRange: { from: start.toISOString(), to: end.toISOString() },
        },
        summary: {
          totalTickets,
          totalUsers,
          open: statusMap['open'] || 0,
          in_progress: statusMap['in_progress'] || 0,
          resolved: statusMap['resolved'] || 0,
          closed: statusMap['closed'] || 0,
          resolutionRate: totalTickets > 0 ? ((resolvedTickets / totalTickets) * 100).toFixed(1) + '%' : '0%',
          averageResolutionTime: `${avgHours}h ${avgMins}m`,
          averageResolutionTimeMinutes: Math.round(resolutionData.avgMinutes || 0),
        },
        ticketsByStatus,
        ticketsByPriority,
        ticketsByCategory,
        agentPerformance,
        dailyTrend,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get quick stats dashboard
 * @route   GET /api/reports/dashboard
 * @access  Private/Admin,Agent
 */
const getDashboard = async (req, res, next) => {
  try {
    const filter = req.user.role === 'agent' ? { assignedTo: req.user._id } : {};

    const [open, inProgress, resolved, closed, urgent, recentTickets] = await Promise.all([
      Ticket.countDocuments({ ...filter, status: 'open' }),
      Ticket.countDocuments({ ...filter, status: 'in_progress' }),
      Ticket.countDocuments({ ...filter, status: 'resolved' }),
      Ticket.countDocuments({ ...filter, status: 'closed' }),
      Ticket.countDocuments({ ...filter, priority: 'urgent', status: { $in: ['open', 'in_progress'] } }),
      Ticket.find(filter).sort({ createdAt: -1 }).limit(5).populate('createdBy', 'name').populate('assignedTo', 'name').select('ticketNumber title status priority createdAt'),
    ]);

    res.status(200).json({
      success: true,
      dashboard: {
        counts: { open, inProgress, resolved, closed, total: open + inProgress + resolved + closed },
        urgentOpen: urgent,
        recentTickets,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { generateReport, getDashboard };
