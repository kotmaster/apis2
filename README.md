# TechSphere Ticket Management API

A production-ready, RESTful Ticket Management API for TechSphere Solutions — a B2B SaaS company. Built with Node.js, Express.js, MongoDB, and Socket.io.

---

## 📁 Folder Structure

```
techsphere-api/
├── src/
│   ├── app.js                    # Main Express app & server entry point
│   ├── config/
│   │   ├── db.js                 # MongoDB connection
│   │   ├── socket.js             # Socket.io initialization & helpers
│   │   └── swagger.js            # Swagger/OpenAPI documentation setup
│   ├── controllers/
│   │   ├── authController.js     # Registration, login, me
│   │   ├── userController.js     # Profile, user management
│   │   ├── ticketController.js   # Full ticket CRUD + comments + auto-assign
│   │   └── reportController.js   # Admin reports and dashboard
│   ├── middleware/
│   │   ├── auth.js               # JWT protect & role-based authorize middleware
│   │   ├── errorHandler.js       # Global error handling middleware
│   │   ├── rateLimiter.js        # Express-rate-limit (general + auth-specific)
│   │   └── validate.js           # express-validator error formatter
│   ├── models/
│   │   ├── User.js               # User schema (name, email, password, role)
│   │   └── Ticket.js             # Ticket schema (with comments sub-document)
│   ├── routes/
│   │   ├── auth.js               # /api/auth/*
│   │   ├── users.js              # /api/users/*
│   │   ├── tickets.js            # /api/tickets/*
│   │   └── reports.js            # /api/reports/*
│   ├── utils/
│   │   ├── email.js              # Nodemailer email templates & sender
│   │   ├── jwt.js                # JWT generate & verify helpers
│   │   ├── logger.js             # Winston logger
│   │   └── slack.js              # Slack webhook integration
│   └── validators/
│       └── index.js              # All express-validator rule sets
├── tests/
│   ├── auth.test.js              # Auth endpoint tests
│   ├── tickets.test.js           # Ticket CRUD + comment tests
│   ├── user.model.test.js        # User model unit tests
│   └── reports.test.js           # Reports endpoint tests
├── scripts/
│   └── seed.js                   # Database seeding script
├── logs/                         # Auto-created log files
├── .env.example                  # Environment variable template
├── package.json
└── README.md
```

---

## 🔑 Key Modules & Middleware

| Module | Purpose |
|--------|---------|
| `middleware/auth.js` | `protect` verifies JWT on every protected route. `authorize(...roles)` restricts access by role. |
| `middleware/errorHandler.js` | Global handler for Mongoose errors, JWT errors, validation errors, and unhandled exceptions. Returns consistent JSON. |
| `middleware/rateLimiter.js` | `100 req/15min` for general API; stricter `10 req/15min` for auth routes. |
| `middleware/validate.js` | Formats `express-validator` errors into a clean `{ field, message }` array. |
| `utils/email.js` | HTML email templates for ticket creation, status updates, assignment, and new comments. Fire-and-forget (won't crash the API on failure). |
| `utils/slack.js` | Sends formatted Slack messages via webhook for ticket created/updated events. |
| `config/socket.js` | Socket.io with JWT auth middleware. Emits `ticket:created`, `ticket:updated`, `ticket:comment`, `ticket:assigned`, `ticket:deleted`. |

---

## 🚀 Running Locally

### Prerequisites

- **Node.js** v18+
- **MongoDB** v6+ (local or [MongoDB Atlas](https://cloud.mongodb.com))
- **npm** v9+

### 1. Clone & Install

```bash
git clone <your-repo-url>
cd techsphere-api
npm install
```

### 2. Configure Environment

```bash
cp .env.example .env
```

Edit `.env` with your values:

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://localhost:27017/techsphere_tickets
JWT_SECRET=your_super_secure_secret_at_least_32_chars
JWT_EXPIRES_IN=7d

# Email (optional — API works without it, just logs warnings)
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=your@gmail.com
EMAIL_PASS=your_app_password

# Slack (optional)
SLACK_WEBHOOK_URL=https://hooks.slack.com/services/...
```

### 3. Seed Database (Optional)

Populates sample users and tickets for development:

```bash
node scripts/seed.js
```

**Sample credentials after seeding:**
- Admin: `alice@techsphere.com` / `Admin1234`
- Agent: `bob@techsphere.com` / `Agent1234`
- Customer: `dave@company.com` / `Customer1234`

### 4. Start the Server

```bash
# Development (with auto-reload)
npm run dev

# Production
npm start
```

The API will be available at:
- **API Base:** `http://localhost:5000/api`
- **Swagger Docs:** `http://localhost:5000/api-docs`
- **Health Check:** `http://localhost:5000/health`

---

## 📊 Generating Reports

Reports are available to **Admin** users only.

### Endpoint: `GET /api/reports`

#### Query Parameters

| Parameter | Values | Description |
|-----------|--------|-------------|
| `period` | `daily`, `weekly`, `monthly` (default), `custom` | Time period |
| `startDate` | ISO 8601 date (e.g. `2025-01-01`) | Required when `period=custom` |
| `endDate` | ISO 8601 date (e.g. `2025-01-31`) | Required when `period=custom` |

#### Examples

```bash
# Monthly report (default)
GET /api/reports
Authorization: Bearer <admin-token>

# Weekly report
GET /api/reports?period=weekly

# Custom date range
GET /api/reports?period=custom&startDate=2025-01-01&endDate=2025-01-31

# Daily (today)
GET /api/reports?period=daily
```

#### Report Response Includes:
- `summary` — totals (tickets, by status), resolution rate, average resolution time
- `ticketsByStatus` — grouped counts
- `ticketsByPriority` — grouped counts
- `ticketsByCategory` — top 10 categories
- `agentPerformance` — per-agent: assigned, resolved, resolution rate, avg time
- `dailyTrend` — day-by-day ticket creation and resolution counts

### Dashboard: `GET /api/reports/dashboard`

Quick counts accessible to both **Admin** and **Agent** roles.

---

## 🔌 WebSocket (Real-Time Updates)

Connect with a JWT token to receive live ticket events:

```javascript
import { io } from 'socket.io-client';

const socket = io('http://localhost:5000', {
  auth: { token: 'your_jwt_token' }
});

// Subscribe to a specific ticket room
socket.emit('join:ticket', ticketId);

// Listen for events
socket.on('ticket:updated', ({ ticket }) => console.log('Updated:', ticket));
socket.on('ticket:comment', ({ comment }) => console.log('New comment:', comment));
socket.on('ticket:assigned', ({ ticket, agent }) => console.log('Assigned to:', agent.name));
socket.on('ticket:created', ({ ticket }) => console.log('New ticket:', ticket));
socket.on('ticket:deleted', ({ ticketId }) => console.log('Deleted:', ticketId));
```

---

## 🧪 Running Tests

```bash
# Run all tests
npm test

# Run with coverage report
npm test -- --coverage

# Watch mode
npm run test:watch
```

Tests use **Jest** + **Supertest** + **mongodb-memory-server** (in-memory MongoDB — no real DB needed).

---

## 📋 API Endpoints Reference

| Method | Endpoint | Role | Description |
|--------|----------|------|-------------|
| POST | `/api/auth/register` | Public | Register new user |
| POST | `/api/auth/login` | Public | Login, receive JWT |
| GET | `/api/auth/me` | All | Get current user |
| GET | `/api/users/profile` | All | Get own profile |
| PATCH | `/api/users/profile` | All | Update own profile |
| PATCH | `/api/users/password` | All | Update own password |
| GET | `/api/users` | Admin | List all users |
| GET | `/api/users/agents` | Admin, Agent | List available agents |
| GET | `/api/users/:id` | Admin | Get user by ID |
| PATCH | `/api/users/:id` | Admin | Update a user |
| POST | `/api/tickets` | All | Create a ticket |
| GET | `/api/tickets` | All | List tickets (filtered) |
| GET | `/api/tickets/:id` | All | Get ticket details |
| PATCH | `/api/tickets/:id` | All* | Update ticket |
| DELETE | `/api/tickets/:id` | Admin, Owner | Delete ticket |
| POST | `/api/tickets/:id/comments` | All | Add comment |
| POST | `/api/tickets/:id/assign` | Admin | Auto-assign to agent |
| GET | `/api/reports` | Admin | Full report |
| GET | `/api/reports/dashboard` | Admin, Agent | Dashboard stats |

*Customers can only edit their own tickets and cannot change status/assignment.

---

## 🛡️ Security Features

- JWT authentication with `7d` expiry
- bcrypt password hashing (12 rounds)
- Role-based access control (Admin, Agent, Customer)
- Rate limiting (100 req/15min general, 10 req/15min on auth routes)
- Helmet.js security headers
- Input validation with express-validator
- CORS configuration

---

## 📧 Email Notifications

Sent automatically (fire-and-forget — won't break the API if SMTP fails):

| Trigger | Recipient |
|---------|-----------|
| Ticket created | Customer |
| Ticket status changed | Customer (ticket creator) |
| Ticket assigned | Agent |
| New comment added | Ticket creator + assigned agent |

Configure `EMAIL_*` in `.env` to enable. Without config, events are logged as warnings.
