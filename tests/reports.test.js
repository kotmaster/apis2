process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test_secret_key_for_jest";

const request = require("supertest");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

let mongoServer;
let app;
let adminToken, agentToken, customerToken;
let adminId;

beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongoServer.getUri();
    app = require("../src/app").app;
    await mongoose.connect(process.env.MONGODB_URI);

    const User = mongoose.model("User");
    const Ticket = mongoose.model("Ticket");

    // First user becomes admin
    const adminRes = await request(app)
        .post("/api/auth/register")
        .send({ name: "Admin", email: "admin@rep.com", password: "Admin1234" });
    adminId = adminRes.body.user._id;
    await User.findByIdAndUpdate(adminId, { role: "admin" });
    const adminLogin = await request(app)
        .post("/api/auth/login")
        .send({ email: "admin@rep.com", password: "Admin1234" });
    adminToken = adminLogin.body.token;

    await User.create({
        name: "Agent",
        email: "agent@rep.com",
        password: "Agent1234",
        role: "agent",
    });
    const agentLogin = await request(app)
        .post("/api/auth/login")
        .send({ email: "agent@rep.com", password: "Agent1234" });
    agentToken = agentLogin.body.token;

    await User.create({
        name: "Cust",
        email: "cust@rep.com",
        password: "Cust12345",
        role: "customer",
    });
    const custLogin = await request(app)
        .post("/api/auth/login")
        .send({ email: "cust@rep.com", password: "Cust12345" });
    customerToken = custLogin.body.token;

    // Use insertMany with explicit ticketNumbers to bypass pre-save hook
    await Ticket.insertMany([
        {
            ticketNumber: "TKT-RPT-001",
            title: "Report ticket alpha test",
            description: "Desc",
            status: "resolved",
            priority: "high",
            createdBy: adminId,
            resolutionTimeMinutes: 60,
        },
        {
            ticketNumber: "TKT-RPT-002",
            title: "Report ticket beta test",
            description: "Desc",
            status: "open",
            priority: "medium",
            createdBy: adminId,
        },
        {
            ticketNumber: "TKT-RPT-003",
            title: "Report ticket gamma test",
            description: "Desc",
            status: "in_progress",
            priority: "low",
            createdBy: adminId,
        },
    ]);
});

afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
});

describe("GET /api/reports", () => {
    it("should return full report for admin", async () => {
        const res = await request(app)
            .get("/api/reports")
            .set("Authorization", `Bearer ${adminToken}`);
        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.report.summary.totalTickets).toBeGreaterThanOrEqual(3);
        expect(res.body.report.ticketsByStatus).toBeInstanceOf(Array);
        expect(res.body.report.ticketsByPriority).toBeInstanceOf(Array);
        expect(res.body.report.agentPerformance).toBeInstanceOf(Array);
        expect(res.body.report.dailyTrend).toBeInstanceOf(Array);
        expect(res.body.report.meta.period).toBe("monthly");
    });

    it("should support weekly period filter", async () => {
        const res = await request(app)
            .get("/api/reports?period=weekly")
            .set("Authorization", `Bearer ${adminToken}`);
        expect(res.status).toBe(200);
        expect(res.body.report.meta.period).toBe("weekly");
    });

    it("should support daily period filter", async () => {
        const res = await request(app)
            .get("/api/reports?period=daily")
            .set("Authorization", `Bearer ${adminToken}`);
        expect(res.status).toBe(200);
        expect(res.body.report.meta.period).toBe("daily");
    });

    it("should support custom date range", async () => {
        const start = new Date();
        start.setMonth(start.getMonth() - 1);
        const res = await request(app)
            .get(
                `/api/reports?period=custom&startDate=${
                    start.toISOString().split("T")[0]
                }&endDate=${new Date().toISOString().split("T")[0]}`
            )
            .set("Authorization", `Bearer ${adminToken}`);
        expect(res.status).toBe(200);
        expect(res.body.report.meta.period).toBe("custom");
    });

    it("should deny access to agents", async () => {
        const res = await request(app)
            .get("/api/reports")
            .set("Authorization", `Bearer ${agentToken}`);
        expect(res.status).toBe(403);
    });

    it("should deny access to customers", async () => {
        const res = await request(app)
            .get("/api/reports")
            .set("Authorization", `Bearer ${customerToken}`);
        expect(res.status).toBe(403);
    });

    it("should return 400 for invalid period", async () => {
        const res = await request(app)
            .get("/api/reports?period=hourly")
            .set("Authorization", `Bearer ${adminToken}`);
        expect(res.status).toBe(400);
    });
});

describe("GET /api/reports/dashboard", () => {
    it("should return dashboard stats for admin", async () => {
        const res = await request(app)
            .get("/api/reports/dashboard")
            .set("Authorization", `Bearer ${adminToken}`);
        expect(res.status).toBe(200);
        expect(res.body.dashboard.counts).toBeDefined();
        expect(res.body.dashboard.counts.total).toBeGreaterThanOrEqual(3);
        expect(res.body.dashboard.recentTickets).toBeInstanceOf(Array);
    });

    it("should return dashboard stats for agent", async () => {
        const res = await request(app)
            .get("/api/reports/dashboard")
            .set("Authorization", `Bearer ${agentToken}`);
        expect(res.status).toBe(200);
    });

    it("should deny access to customer", async () => {
        const res = await request(app)
            .get("/api/reports/dashboard")
            .set("Authorization", `Bearer ${customerToken}`);
        expect(res.status).toBe(403);
    });
});
