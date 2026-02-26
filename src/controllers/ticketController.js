const Ticket = require('../models/Ticket');
const User = require('../models/User');
const { sendTicketCreatedEmail, sendStatusUpdateEmail, sendTicketAssignedEmail, sendNewCommentEmail } = require('../utils/email');
const { emitTicketUpdate, emitToUser } = require('../config/socket');
const logger = require('../utils/logger');

/**
 * @desc    Create a new ticket
 * @route   POST /api/tickets
 * @access  Private
 */
const createTicket = async (req, res, next) => {
  try {
    const { title, description, priority, category, tags, dueDate } = req.body;

    const ticket = await Ticket.create({
      title,
      description,
      priority: priority || 'medium',
      category: category || 'General',
      tags: tags || [],
      dueDate: dueDate || null,
      createdBy: req.user._id,
    });

    await ticket.populate('createdBy', 'name email role');

    // Notifications (fire-and-forget)
    sendTicketCreatedEmail(ticket, req.user).catch(logger.error);

    // Real-time event
    emitToUser(req.user._id.toString(), 'ticket:created', { ticket });

    logger.info(`Ticket created: ${ticket.ticketNumber} by ${req.user.email}`);

    res.status(201).json({ success: true, message: 'Ticket created successfully.', ticket });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get all tickets with filtering & pagination
 * @route   GET /api/tickets
 * @access  Private
 */
const getTickets = async (req, res, next) => {
  try {
    const { status, priority, assignedTo, category, search, page = 1, limit = 20, sortBy = 'createdAt', order = 'desc' } = req.query;

    const filter = {};

    // Customers can only see their own tickets
    if (req.user.role === 'customer') {
      filter.createdBy = req.user._id;
    }

    if (status) filter.status = status;
    if (priority) filter.priority = priority;
    if (category) filter.category = { $regex: category, $options: 'i' };
    if (assignedTo) filter.assignedTo = assignedTo;
    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { ticketNumber: { $regex: search, $options: 'i' } },
      ];
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const sortOrder = order === 'asc' ? 1 : -1;

    const [tickets, total] = await Promise.all([
      Ticket.find(filter)
        .populate('createdBy', 'name email')
        .populate('assignedTo', 'name email')
        .sort({ [sortBy]: sortOrder })
        .skip(skip)
        .limit(parseInt(limit))
        .select('-comments'),
      Ticket.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      total,
      page: parseInt(page),
      pages: Math.ceil(total / parseInt(limit)),
      tickets,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get a single ticket by ID
 * @route   GET /api/tickets/:id
 * @access  Private
 */
const getTicketById = async (req, res, next) => {
  try {
    const ticket = await Ticket.findById(req.params.id)
      .populate('createdBy', 'name email role')
      .populate('assignedTo', 'name email role')
      .populate('comments.author', 'name email role');

    if (!ticket) return res.status(404).json({ success: false, message: 'Ticket not found.' });

    // Customers can only view their own tickets
    if (req.user.role === 'customer' && ticket.createdBy._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    // Filter out internal comments for customers
    if (req.user.role === 'customer') {
      ticket.comments = ticket.comments.filter((c) => !c.isInternal);
    }

    res.status(200).json({ success: true, ticket });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update a ticket
 * @route   PATCH /api/tickets/:id
 * @access  Private
 */
const updateTicket = async (req, res, next) => {
  try {
    const ticket = await Ticket.findById(req.params.id);
    if (!ticket) return res.status(404).json({ success: false, message: 'Ticket not found.' });

    // Only admins, agents, or the ticket creator can update
    const isOwner = ticket.createdBy.toString() === req.user._id.toString();
    if (req.user.role === 'customer' && !isOwner) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    // Customers can't change status or assignment
    if (req.user.role === 'customer') {
      delete req.body.status;
      delete req.body.assignedTo;
    }

    const oldStatus = ticket.status;
    const { title, description, status, priority, category, tags, assignedTo, dueDate } = req.body;

    if (title) ticket.title = title;
    if (description) ticket.description = description;
    if (status) ticket.status = status;
    if (priority) ticket.priority = priority;
    if (category) ticket.category = category;
    if (tags) ticket.tags = tags;
    if (dueDate !== undefined) ticket.dueDate = dueDate;

    let newAgent = null;
    if (assignedTo !== undefined) {
      if (assignedTo === null) {
        ticket.assignedTo = null;
      } else {
        const agent = await User.findOne({ _id: assignedTo, role: { $in: ['agent', 'admin'] } });
        if (!agent) return res.status(400).json({ success: false, message: 'Assigned user must be an agent or admin.' });
        ticket.assignedTo = assignedTo;
        newAgent = agent;
      }
    }

    await ticket.save();
    await ticket.populate('createdBy', 'name email');
    await ticket.populate('assignedTo', 'name email');

    // Notifications
    if (status && status !== oldStatus) {
      const creator = await User.findById(ticket.createdBy._id);
      sendStatusUpdateEmail(ticket, creator).catch(logger.error);
    }

    if (newAgent) {
      sendTicketAssignedEmail(ticket, newAgent).catch(logger.error);
    }

    // Real-time updates
    emitTicketUpdate(ticket._id.toString(), 'ticket:updated', { ticket, updatedBy: req.user._id });

    logger.info(`Ticket ${ticket.ticketNumber} updated by ${req.user.email}`);
    res.status(200).json({ success: true, message: 'Ticket updated successfully.', ticket });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete a ticket
 * @route   DELETE /api/tickets/:id
 * @access  Private/Admin
 */
const deleteTicket = async (req, res, next) => {
  try {
    const ticket = await Ticket.findById(req.params.id);
    if (!ticket) return res.status(404).json({ success: false, message: 'Ticket not found.' });

    // Only admin can delete, or customer deleting their own open ticket
    if (req.user.role === 'customer') {
      if (ticket.createdBy.toString() !== req.user._id.toString()) {
        return res.status(403).json({ success: false, message: 'Access denied.' });
      }
      if (ticket.status !== 'open') {
        return res.status(400).json({ success: false, message: 'You can only delete open tickets.' });
      }
    }

    await Ticket.deleteOne({ _id: req.params.id });

    emitTicketUpdate(ticket._id.toString(), 'ticket:deleted', { ticketId: ticket._id });
    logger.info(`Ticket ${ticket.ticketNumber} deleted by ${req.user.email}`);

    res.status(200).json({ success: true, message: 'Ticket deleted successfully.' });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Add a comment to a ticket
 * @route   POST /api/tickets/:id/comments
 * @access  Private
 */
const addComment = async (req, res, next) => {
  try {
    const { message, isInternal } = req.body;

    const ticket = await Ticket.findById(req.params.id);
    if (!ticket) return res.status(404).json({ success: false, message: 'Ticket not found.' });

    // Customers can't post internal comments
    const internal = req.user.role === 'customer' ? false : (isInternal || false);

    // Customers can only comment on their own tickets
    if (req.user.role === 'customer' && ticket.createdBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    ticket.comments.push({ message, author: req.user._id, isInternal: internal });
    await ticket.save();
    await ticket.populate('comments.author', 'name email role');

    const newComment = ticket.comments[ticket.comments.length - 1];

    // Notify ticket creator and assigned agent
    const usersToNotify = new Set();
    if (ticket.createdBy.toString() !== req.user._id.toString()) usersToNotify.add(ticket.createdBy.toString());
    if (ticket.assignedTo && ticket.assignedTo.toString() !== req.user._id.toString()) usersToNotify.add(ticket.assignedTo.toString());

    for (const userId of usersToNotify) {
      const recipient = await User.findById(userId);
      if (recipient) sendNewCommentEmail(ticket, req.user, recipient).catch(logger.error);
    }

    // Real-time
    emitTicketUpdate(ticket._id.toString(), 'ticket:comment', { ticketId: ticket._id, comment: newComment });

    res.status(201).json({ success: true, message: 'Comment added.', comment: newComment });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Auto-assign ticket to least-loaded available agent
 * @route   POST /api/tickets/:id/assign
 * @access  Private/Admin
 */
const autoAssignTicket = async (req, res, next) => {
  try {
    const ticket = await Ticket.findById(req.params.id);
    if (!ticket) return res.status(404).json({ success: false, message: 'Ticket not found.' });

    // Find the agent with the fewest open tickets
    const agents = await User.find({ role: 'agent', isActive: true });
    if (!agents.length) return res.status(400).json({ success: false, message: 'No active agents available.' });

    const agentLoads = await Promise.all(
      agents.map(async (agent) => ({
        agent,
        load: await Ticket.countDocuments({ assignedTo: agent._id, status: { $in: ['open', 'in_progress'] } }),
      }))
    );

    agentLoads.sort((a, b) => a.load - b.load);
    const selectedAgent = agentLoads[0].agent;

    ticket.assignedTo = selectedAgent._id;
    if (ticket.status === 'open') ticket.status = 'in_progress';
    await ticket.save();
    await ticket.populate('assignedTo', 'name email');

    sendTicketAssignedEmail(ticket, selectedAgent).catch(logger.error);
    emitTicketUpdate(ticket._id.toString(), 'ticket:assigned', { ticket, agent: selectedAgent });

    logger.info(`Ticket ${ticket.ticketNumber} auto-assigned to ${selectedAgent.email}`);
    res.status(200).json({ success: true, message: `Ticket assigned to ${selectedAgent.name}.`, ticket });
  } catch (error) {
    next(error);
  }
};

module.exports = { createTicket, getTickets, getTicketById, updateTicket, deleteTicket, addComment, autoAssignTicket };
