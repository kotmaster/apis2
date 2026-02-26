# TechSphere API — Manual Testing Guide

This guide shows how to manually test every API endpoint using **cURL** (terminal) and **Postman**.

---

## 1. Setup

### Start the server
```bash
cp .env.example .env   # fill in your values
npm run dev            # http://localhost:5000
```

### Swagger UI (easiest way to explore)
Open: **http://localhost:5000/api-docs**

Click "Authorize" → paste your JWT token → test any endpoint directly in the browser.

---

## 2. Authentication

### Register (First user auto-becomes Admin)
```bash
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Alice Admin","email":"alice@techsphere.com","password":"Admin1234"}'
```

**Expected:** `201` + `{ token: "...", user: { role: "admin" } }`

---

### Register an Agent
```bash
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Bob Agent","email":"bob@techsphere.com","password":"Agent1234","role":"agent"}'
```

> **Note:** Only admins can create agents. Use the admin token in the `Authorization` header if you get a 403.

---

### Register a Customer
```bash
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Dave Customer","email":"dave@company.com","password":"Customer1234","role":"customer"}'
```

---

### Login
```bash
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"alice@techsphere.com","password":"Admin1234"}'
```

**Copy the token** from the response — you'll use it in all subsequent requests as:
```
-H "Authorization: Bearer YOUR_TOKEN_HERE"
```

**Save tokens for each role (replace with real values):**
```bash
ADMIN_TOKEN="eyJhbGci..."
AGENT_TOKEN="eyJhbGci..."
CUSTOMER_TOKEN="eyJhbGci..."
```

---

### Get Current User
```bash
curl http://localhost:5000/api/auth/me \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

**Expected:** `200` + user profile

**Test failure — no token:**
```bash
curl http://localhost:5000/api/auth/me
```
**Expected:** `401 Unauthorized`

---

## 3. User Management

### Get Own Profile
```bash
curl http://localhost:5000/api/users/profile \
  -H "Authorization: Bearer $CUSTOMER_TOKEN"
```

---

### Update Own Profile
```bash
curl -X PATCH http://localhost:5000/api/users/profile \
  -H "Authorization: Bearer $CUSTOMER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"Dave Updated","department":"Sales"}'
```

**Expected:** `200` + updated user object

---

### Update Password
```bash
curl -X PATCH http://localhost:5000/api/users/password \
  -H "Authorization: Bearer $CUSTOMER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"currentPassword":"Customer1234","newPassword":"NewSecure99A"}'
```

**Test failure — wrong current password:**
```bash
curl -X PATCH http://localhost:5000/api/users/password \
  -H "Authorization: Bearer $CUSTOMER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"currentPassword":"WrongPassword","newPassword":"New1234Abc"}'
```
**Expected:** `401 Unauthorized`

---

### List All Users (Admin only)
```bash
curl "http://localhost:5000/api/users?role=agent&page=1&limit=10" \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

**Test failure — customer tries to access:**
```bash
curl http://localhost:5000/api/users \
  -H "Authorization: Bearer $CUSTOMER_TOKEN"
```
**Expected:** `403 Forbidden`

---

### Get Available Agents
```bash
curl http://localhost:5000/api/users/agents \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

---

## 4. Ticket Management

### Create a Ticket
```bash
curl -X POST http://localhost:5000/api/tickets \
  -H "Authorization: Bearer $CUSTOMER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Login page shows blank screen",
    "description": "After submitting credentials the page goes white. Tried in Chrome and Firefox.",
    "priority": "high",
    "category": "Bug",
    "tags": ["login", "frontend"]
  }'
```

**Expected:** `201` + ticket with auto-generated `ticketNumber` like `TKT-00001`

**Save the ticket ID:**
```bash
TICKET_ID="64a1b2c3d4e5f6789012abcd"
```

---

### Test Validation — Title Too Short
```bash
curl -X POST http://localhost:5000/api/tickets \
  -H "Authorization: Bearer $CUSTOMER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"title":"Hi","description":"Short title should fail."}'
```
**Expected:** `400` with validation errors array

---

### List All Tickets
```bash
# Admin sees all tickets
curl http://localhost:5000/api/tickets \
  -H "Authorization: Bearer $ADMIN_TOKEN"

# Customer sees only their own
curl http://localhost:5000/api/tickets \
  -H "Authorization: Bearer $CUSTOMER_TOKEN"
```

---

### Filter Tickets
```bash
# Filter by status
curl "http://localhost:5000/api/tickets?status=open" \
  -H "Authorization: Bearer $ADMIN_TOKEN"

# Filter by priority
curl "http://localhost:5000/api/tickets?priority=high" \
  -H "Authorization: Bearer $ADMIN_TOKEN"

# Search by keyword
curl "http://localhost:5000/api/tickets?search=login" \
  -H "Authorization: Bearer $ADMIN_TOKEN"

# Paginate (page 2, 5 per page)
curl "http://localhost:5000/api/tickets?page=2&limit=5" \
  -H "Authorization: Bearer $ADMIN_TOKEN"

# Sort by priority ascending
curl "http://localhost:5000/api/tickets?sortBy=priority&order=asc" \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

---

### Get a Specific Ticket
```bash
curl http://localhost:5000/api/tickets/$TICKET_ID \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

**Test failure — customer viewing someone else's ticket:**
```bash
curl http://localhost:5000/api/tickets/$TICKET_ID \
  -H "Authorization: Bearer $AGENT_TOKEN"   # agent can view all
```

---

### Update Ticket Status (Agent/Admin)
```bash
curl -X PATCH http://localhost:5000/api/tickets/$TICKET_ID \
  -H "Authorization: Bearer $AGENT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"status":"in_progress"}'
```

**Resolve a ticket:**
```bash
curl -X PATCH http://localhost:5000/api/tickets/$TICKET_ID \
  -H "Authorization: Bearer $AGENT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"status":"resolved"}'
```
**Expected:** `resolvedAt` and `resolutionTimeMinutes` are now populated

---

### Assign Ticket to a Specific Agent
```bash
# Replace AGENT_USER_ID with a real agent's _id from GET /api/users/agents
curl -X PATCH http://localhost:5000/api/tickets/$TICKET_ID \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"assignedTo":"AGENT_USER_ID"}'
```

---

### Auto-Assign Ticket (Admin only)
Assigns to the agent with the fewest open tickets:
```bash
curl -X POST http://localhost:5000/api/tickets/$TICKET_ID/assign \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

**Expected:** `200` + ticket with `assignedTo` populated + status changes to `in_progress`

---

### Add a Comment (Customer)
```bash
curl -X POST http://localhost:5000/api/tickets/$TICKET_ID/comments \
  -H "Authorization: Bearer $CUSTOMER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"message":"Any update on this? It is still happening on my end."}'
```

### Add an Internal Note (Agent only)
```bash
curl -X POST http://localhost:5000/api/tickets/$TICKET_ID/comments \
  -H "Authorization: Bearer $AGENT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"message":"Checked DB logs — looks like a cache issue. Escalating to backend team.","isInternal":true}'
```

> Internal notes will **not appear** when the customer fetches the ticket.

---

### Delete a Ticket (Admin)
```bash
curl -X DELETE http://localhost:5000/api/tickets/$TICKET_ID \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```
**Expected:** `200 { success: true, message: "Ticket deleted successfully." }`

---

## 5. Reports (Admin only)

### Monthly Report (default)
```bash
curl http://localhost:5000/api/reports \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

**Response includes:**
- `summary` — total tickets, status breakdown, resolution rate, avg resolution time
- `ticketsByStatus` — array of `{ _id: "open", count: 5 }`
- `ticketsByPriority` — array
- `ticketsByCategory` — top 10 categories
- `agentPerformance` — per-agent stats
- `dailyTrend` — day-by-day counts

---

### Weekly Report
```bash
curl "http://localhost:5000/api/reports?period=weekly" \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

### Daily Report (Today)
```bash
curl "http://localhost:5000/api/reports?period=daily" \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

### Custom Date Range
```bash
curl "http://localhost:5000/api/reports?period=custom&startDate=2025-01-01&endDate=2025-01-31" \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

### Dashboard Quick Stats
```bash
curl http://localhost:5000/api/reports/dashboard \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

**Test failure — agent denied from full reports:**
```bash
curl http://localhost:5000/api/reports \
  -H "Authorization: Bearer $AGENT_TOKEN"
```
**Expected:** `403 Forbidden`

---

## 6. Rate Limiting Test

Send 11+ rapid auth requests to trigger the auth rate limiter (10 req/15min):
```bash
for i in {1..12}; do
  curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:5000/api/auth/login \
    -H "Content-Type: application/json" \
    -d '{"email":"test@test.com","password":"wrong"}'
done
```
**Expected:** First 10 return `401`, then `429 Too Many Requests`

---

## 7. Health Check
```bash
curl http://localhost:5000/health
```
**Expected:** `{ "status": "OK", "timestamp": "..." }`

---

## 8. Using Postman (GUI Alternative)

1. **Import**: Create a new collection → add requests for each endpoint above
2. **Environment Variables**: Set `baseUrl = http://localhost:5000`, `adminToken`, `agentToken`, `customerToken`
3. **Auth**: In each request → Authorization tab → Bearer Token → `{{adminToken}}`
4. **Auto-save token after login**: In the Login request → Tests tab:
   ```javascript
   const json = pm.response.json();
   pm.environment.set("adminToken", json.token);
   ```
5. **Run the Collection Runner** to execute all tests in sequence

---

## 9. Running Automated Tests

```bash
# Run all tests (uses in-memory MongoDB — no setup needed)
npm test

# With coverage report
npm test -- --coverage

# Run a single test file
npx jest tests/auth.test.js --verbose

# Watch mode during development
npm run test:watch
```

**What's tested automatically:**
- ✅ Register / Login / Token validation (12 tests)
- ✅ User model (password hashing, uniqueness, validation) (8 tests)
- ✅ Ticket CRUD + comments + role permissions (15 tests)
- ✅ Reports (periods, access control, dashboard) (9 tests)
