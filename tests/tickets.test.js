process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test_secret_key_for_jest";

const request = require("supertest");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

let mongoServer;
let app;
let adminToken, agentToken, customerToken;
let adminId, agentId, customerId;

beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongoServer.getUri();
    app = require("../src/app").app;
    await mongoose.connect(process.env.MONGODB_URI);

    const User = mongoose.model("User");

    // First registered user becomes admin
    const adminRes = await request(app)
        .post("/api/auth/register")
        .send({
            name: "Admin",
            email: "admin@test.com",
            password: "Admin1234",
        });
    adminId = adminRes.body.user._id;
    await User.findByIdAndUpdate(adminId, { role: "admin" });
    const adminLogin = await request(app)
        .post("/api/auth/login")
        .send({ email: "admin@test.com", password: "Admin1234" });
    adminToken = adminLogin.body.token;

    const agent = await User.create({
        name: "Agent",
        email: "agent@test.com",
        password: "Agent1234",
        role: "agent",
    });
    agentId = agent._id.toString();
    const agentLogin = await request(app)
        .post("/api/auth/login")
        .send({ email: "agent@test.com", password: "Agent1234" });
    agentToken = agentLogin.body.token;

    const customer = await User.create({
        name: "Customer",
        email: "customer@test.com",
        password: "Customer1234",
        role: "customer",
    });
    customerId = customer._id.toString();
    const custLogin = await request(app)
        .post("/api/auth/login")
        .send({ email: "customer@test.com", password: "Customer1234" });
    customerToken = custLogin.body.token;
});

afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
});

afterEach(async () => {
    const Ticket = mongoose.model("Ticket");
    await Ticket.deleteMany({});
});

// ─── POST /api/tickets ────────────────────────────────────────────────────────

describe("POST /api/tickets", () => {
    it("should create a ticket successfully", async () => {
        const res = await request(app)
            .post("/api/tickets")
            .set("Authorization", `Bearer ${customerToken}`)
            .send({
                title: "Test ticket title here",
                description: "This is a detailed description of the issue.",
            });

        expect(res.status).toBe(201);
        expect(res.body.success).toBe(true);
        expect(res.body.ticket.ticketNumber).toMatch(/^TKT-/);
        expect(res.body.ticket.status).toBe("open");
    });

    it("should return 400 for missing title", async () => {
        const res = await request(app)
            .post("/api/tickets")
            .set("Authorization", `Bearer ${customerToken}`)
            .send({ description: "No title provided" });
        expect(res.status).toBe(400);
    });

    it("should return 400 for title too short", async () => {
        const res = await request(app)
            .post("/api/tickets")
            .set("Authorization", `Bearer ${customerToken}`)
            .send({ title: "Hi", description: "Description here." });
        expect(res.status).toBe(400);
    });

    it("should return 401 for unauthenticated request", async () => {
        const res = await request(app)
            .post("/api/tickets")
            .send({
                title: "Unauthorized ticket",
                description: "Should fail.",
            });
        expect(res.status).toBe(401);
    });

    it("should create ticket with priority and category", async () => {
        const res = await request(app)
            .post("/api/tickets")
            .set("Authorization", `Bearer ${customerToken}`)
            .send({
                title: "High priority bug report issue",
                description: "Critical error in production.",
                priority: "high",
                category: "Bug",
                tags: ["production", "critical"],
            });

        expect(res.status).toBe(201);
        expect(res.body.ticket.priority).toBe("high");
        expect(res.body.ticket.category).toBe("Bug");
        expect(res.body.ticket.tags).toContain("production");
    });
});

// ─── GET /api/tickets ─────────────────────────────────────────────────────────

describe("GET /api/tickets", () => {
    beforeEach(async () => {
        const Ticket = mongoose.model("Ticket");
        // Insert with explicit ticketNumbers to avoid the pre-save hook race
        await Ticket.insertMany([
            {
                ticketNumber: "TKT-TEST-001",
                title: "Open ticket one here",
                description: "Desc",
                status: "open",
                priority: "high",
                createdBy: customerId,
            },
            {
                ticketNumber: "TKT-TEST-002",
                title: "In progress ticket here",
                description: "Desc",
                status: "in_progress",
                priority: "medium",
                createdBy: customerId,
            },
            {
                ticketNumber: "TKT-TEST-003",
                title: "Resolved ticket here admin",
                description: "Desc",
                status: "resolved",
                priority: "low",
                createdBy: adminId,
            },
        ]);
    });

    it("should list all tickets for admin", async () => {
        const res = await request(app)
            .get("/api/tickets")
            .set("Authorization", `Bearer ${adminToken}`);
        expect(res.status).toBe(200);
        expect(res.body.tickets.length).toBe(3);
        expect(res.body.total).toBe(3);
    });

    it("should only show own tickets for customer", async () => {
        const res = await request(app)
            .get("/api/tickets")
            .set("Authorization", `Bearer ${customerToken}`);
        expect(res.status).toBe(200);
        expect(res.body.tickets.length).toBe(2);
    });

    it("should filter by status", async () => {
        const res = await request(app)
            .get("/api/tickets?status=open")
            .set("Authorization", `Bearer ${adminToken}`);
        expect(res.status).toBe(200);
        expect(res.body.tickets.every((t) => t.status === "open")).toBe(true);
    });

    it("should support search", async () => {
        const res = await request(app)
            .get("/api/tickets?search=progress")
            .set("Authorization", `Bearer ${adminToken}`);
        expect(res.status).toBe(200);
        expect(res.body.tickets.length).toBe(1);
    });

    it("should support pagination", async () => {
        const res = await request(app)
            .get("/api/tickets?page=1&limit=2")
            .set("Authorization", `Bearer ${adminToken}`);
        expect(res.status).toBe(200);
        expect(res.body.tickets.length).toBe(2);
        expect(res.body.pages).toBe(2);
    });
});

// ─── GET /api/tickets/:id ────────────────────────────────────────────────────

describe("GET /api/tickets/:id", () => {
    let ticketId, otherTicketId;

    beforeEach(async () => {
        const Ticket = mongoose.model("Ticket");
        const t1 = await Ticket.create({
            ticketNumber: `TKT-${Date.now()}-A`,
            title: "Customer own ticket test",
            description: "Detailed description",
            createdBy: customerId,
        });
        const t2 = await Ticket.create({
            ticketNumber: `TKT-${Date.now()}-B`,
            title: "Admin ticket not customer",
            description: "Not yours",
            createdBy: adminId,
        });
        ticketId = t1._id.toString();
        otherTicketId = t2._id.toString();
    });

    it("should get ticket by ID", async () => {
        const res = await request(app)
            .get(`/api/tickets/${ticketId}`)
            .set("Authorization", `Bearer ${customerToken}`);
        expect(res.status).toBe(200);
        expect(res.body.ticket._id).toBe(ticketId);
    });

    it("should return 404 for non-existent ticket", async () => {
        const fakeId = new mongoose.Types.ObjectId();
        const res = await request(app)
            .get(`/api/tickets/${fakeId}`)
            .set("Authorization", `Bearer ${adminToken}`);
        expect(res.status).toBe(404);
    });

    it("should deny customer from viewing other customers tickets", async () => {
        const res = await request(app)
            .get(`/api/tickets/${otherTicketId}`)
            .set("Authorization", `Bearer ${customerToken}`);
        expect(res.status).toBe(403);
    });
});

// ─── PATCH /api/tickets/:id ──────────────────────────────────────────────────

describe("PATCH /api/tickets/:id", () => {
    let ticketId;

    beforeEach(async () => {
        const Ticket = mongoose.model("Ticket");
        const t = await Ticket.create({
            ticketNumber: `TKT-${Date.now()}-U`,
            title: "Ticket to be updated now",
            description: "Original description",
            createdBy: customerId,
        });
        ticketId = t._id.toString();
    });

    it("should update ticket status as agent", async () => {
        const res = await request(app)
            .patch(`/api/tickets/${ticketId}`)
            .set("Authorization", `Bearer ${agentToken}`)
            .send({ status: "in_progress" });
        expect(res.status).toBe(200);
        expect(res.body.ticket.status).toBe("in_progress");
    });

    it("should set resolvedAt when status changes to resolved", async () => {
        const res = await request(app)
            .patch(`/api/tickets/${ticketId}`)
            .set("Authorization", `Bearer ${agentToken}`)
            .send({ status: "resolved" });
        expect(res.status).toBe(200);
        expect(res.body.ticket.resolvedAt).toBeDefined();
        expect(res.body.ticket.resolutionTimeMinutes).toBeGreaterThanOrEqual(0);
    });

    it("should prevent customer from updating status", async () => {
        const res = await request(app)
            .patch(`/api/tickets/${ticketId}`)
            .set("Authorization", `Bearer ${customerToken}`)
            .send({ status: "resolved" });
        expect(res.status).toBe(200);
        expect(res.body.ticket.status).toBe("open"); // status change ignored for customer
    });
});

// ─── DELETE /api/tickets/:id ─────────────────────────────────────────────────

describe("DELETE /api/tickets/:id", () => {
    it("should allow admin to delete any ticket", async () => {
        const Ticket = mongoose.model("Ticket");
        const t = await Ticket.create({
            ticketNumber: `TKT-${Date.now()}-D`,
            title: "Ticket for deletion testing",
            description: "Will be deleted",
            createdBy: customerId,
        });

        const res = await request(app)
            .delete(`/api/tickets/${t._id}`)
            .set("Authorization", `Bearer ${adminToken}`);
        expect(res.status).toBe(200);
        expect(await Ticket.findById(t._id)).toBeNull();
    });

    it("should return 403 for customer trying to delete another users ticket", async () => {
        const Ticket = mongoose.model("Ticket");
        const t = await Ticket.create({
            ticketNumber: `TKT-${Date.now()}-E`,
            title: "Another customer ticket here",
            description: "Description",
            createdBy: adminId,
        });

        const res = await request(app)
            .delete(`/api/tickets/${t._id}`)
            .set("Authorization", `Bearer ${customerToken}`);
        expect(res.status).toBe(403);
    });
});

// ─── POST /api/tickets/:id/comments ─────────────────────────────────────────

describe("POST /api/tickets/:id/comments", () => {
    let ticketId;

    beforeEach(async () => {
        const Ticket = mongoose.model("Ticket");
        const t = await Ticket.create({
            ticketNumber: `TKT-${Date.now()}-C`,
            title: "Ticket with comments here now",
            description: "Description",
            createdBy: customerId,
        });
        ticketId = t._id.toString();
    });

    it("should add a comment", async () => {
        const res = await request(app)
            .post(`/api/tickets/${ticketId}/comments`)
            .set("Authorization", `Bearer ${customerToken}`)
            .send({ message: "This is my comment on the ticket." });
        expect(res.status).toBe(201);
        expect(res.body.comment.message).toBe(
            "This is my comment on the ticket."
        );
    });

    it("should return 400 for empty comment", async () => {
        const res = await request(app)
            .post(`/api/tickets/${ticketId}/comments`)
            .set("Authorization", `Bearer ${customerToken}`)
            .send({ message: "" });
        expect(res.status).toBe(400);
    });

    it("should force isInternal=false for customer comments", async () => {
        const res = await request(app)
            .post(`/api/tickets/${ticketId}/comments`)
            .set("Authorization", `Bearer ${customerToken}`)
            .send({
                message: "Trying to make internal note here.",
                isInternal: true,
            });
        expect(res.status).toBe(201);
        expect(res.body.comment.isInternal).toBe(false);
    });
});
