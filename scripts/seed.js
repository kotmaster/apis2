/**
 * Database Seed Script
 * Run: node scripts/seed.js
 * Populates the database with sample data for development/testing.
 */

require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../src/models/User');
const Ticket = require('../src/models/Ticket');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/techsphere_tickets';

const sampleUsers = [
  { name: 'Alice Admin', email: 'alice@techsphere.com', password: 'Admin1234', role: 'admin', department: 'IT' },
  { name: 'Bob Agent', email: 'bob@techsphere.com', password: 'Agent1234', role: 'agent', department: 'Support' },
  { name: 'Carol Agent', email: 'carol@techsphere.com', password: 'Agent1234', role: 'agent', department: 'Support' },
  { name: 'Dave Customer', email: 'dave@company.com', password: 'Customer1234', role: 'customer' },
  { name: 'Eve Customer', email: 'eve@company.com', password: 'Customer1234', role: 'customer' },
];

const ticketTemplates = [
  { title: 'Login page throwing 500 error', description: 'Users cannot log in. Getting HTTP 500 on POST /auth/login.', status: 'open', priority: 'urgent', category: 'Bug' },
  { title: 'Export to CSV not working', description: 'The export button does nothing when clicked.', status: 'in_progress', priority: 'high', category: 'Bug' },
  { title: 'Add dark mode support', description: 'Request for a dark mode toggle in user settings.', status: 'open', priority: 'low', category: 'Feature Request' },
  { title: 'Dashboard loads slowly', description: 'Dashboard takes 10+ seconds to load for accounts with >1000 tickets.', status: 'in_progress', priority: 'high', category: 'Performance' },
  { title: 'Email notifications delayed', description: 'Status update emails are arriving 30-60 minutes late.', status: 'resolved', priority: 'medium', category: 'Bug', resolutionTimeMinutes: 180 },
  { title: 'Missing pagination on ticket list', description: 'All tickets load at once causing browser freeze.', status: 'resolved', priority: 'medium', category: 'Bug', resolutionTimeMinutes: 90 },
  { title: 'Request for API key management UI', description: 'Admins need a UI to manage and rotate API keys.', status: 'open', priority: 'medium', category: 'Feature Request' },
  { title: 'Password reset email not arriving', description: 'Multiple users reporting they are not receiving reset emails.', status: 'closed', priority: 'high', category: 'Bug', resolutionTimeMinutes: 45 },
];

const seed = async () => {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Clear existing data
    await User.deleteMany({});
    await Ticket.deleteMany({});
    console.log('🗑️  Cleared existing data');

    // Create users
    const createdUsers = await User.create(sampleUsers);
    console.log(`👥 Created ${createdUsers.length} users`);

    const admin = createdUsers.find((u) => u.role === 'admin');
    const agents = createdUsers.filter((u) => u.role === 'agent');
    const customers = createdUsers.filter((u) => u.role === 'customer');

    // Create tickets
    const tickets = await Promise.all(
      ticketTemplates.map((t, i) => {
        const customer = customers[i % customers.length];
        const agent = ['in_progress', 'resolved', 'closed'].includes(t.status) ? agents[i % agents.length] : null;
        const resolvedAt = t.resolutionTimeMinutes ? new Date(Date.now() - t.resolutionTimeMinutes * 60000) : null;

        return Ticket.create({
          ...t,
          createdBy: customer._id,
          assignedTo: agent?._id || null,
          resolvedAt,
          closedAt: t.status === 'closed' ? new Date() : null,
        });
      })
    );
    console.log(`🎫 Created ${tickets.length} tickets`);

    // Add a comment to first ticket
    const firstTicket = tickets[0];
    firstTicket.comments.push({
      message: 'We are investigating this issue. Will update shortly.',
      author: agents[0]._id,
      isInternal: false,
    });
    firstTicket.comments.push({
      message: 'Internal note: Looks like a DB connection pool exhaustion.',
      author: admin._id,
      isInternal: true,
    });
    await firstTicket.save();

    console.log('\n🌱 Seed complete! Sample credentials:');
    console.log('  Admin:    alice@techsphere.com / Admin1234');
    console.log('  Agent:    bob@techsphere.com / Agent1234');
    console.log('  Customer: dave@company.com / Customer1234');
    console.log('\n🚀 Start the server: npm run dev');

    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error('❌ Seed failed:', err.message);
    process.exit(1);
  }
};

seed();
