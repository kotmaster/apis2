process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test_secret_key_for_jest";

const request = require("supertest");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

let mongoServer;
let app;

beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongoServer.getUri();
    app = require("../src/app").app;
    await mongoose.connect(process.env.MONGODB_URI);
});

afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
});

afterEach(async () => {
    const collections = mongoose.connection.collections;
    for (const key in collections) {
        await collections[key].deleteMany({});
    }
});

// ─── Register ────────────────────────────────────────────────────────────────

describe("POST /api/auth/register", () => {
    it("should register a new user and return a token", async () => {
        const res = await request(app).post("/api/auth/register").send({
            name: "Test User",
            email: "test@example.com",
            password: "TestPass1",
        });
        expect(res.status).toBe(201);
        expect(res.body.success).toBe(true);
        expect(res.body.token).toBeDefined();
        expect(res.body.user.email).toBe("test@example.com");
        expect(res.body.user.password).toBeUndefined();
    });

    it("should assign admin role to the first registered user", async () => {
        const res = await request(app).post("/api/auth/register").send({
            name: "First Admin",
            email: "admin@example.com",
            password: "AdminPass1",
        });
        expect(res.status).toBe(201);
        expect(res.body.user.role).toBe("admin");
    });

    it("should return 409 for duplicate email", async () => {
        await request(app)
            .post("/api/auth/register")
            .send({
                name: "First",
                email: "dup@example.com",
                password: "DupPass123",
            });
        const res = await request(app)
            .post("/api/auth/register")
            .send({
                name: "Second",
                email: "dup@example.com",
                password: "DupPass456",
            });
        expect(res.status).toBe(409);
        expect(res.body.success).toBe(false);
    });

    it("should return 400 for invalid email format", async () => {
        const res = await request(app)
            .post("/api/auth/register")
            .send({
                name: "Test",
                email: "not-an-email",
                password: "TestPass1",
            });
        expect(res.status).toBe(400);
        expect(res.body.errors).toBeDefined();
    });

    it("should return 400 for password too short", async () => {
        const res = await request(app)
            .post("/api/auth/register")
            .send({
                name: "Test",
                email: "test@example.com",
                password: "12345",
            });
        expect(res.status).toBe(400);
    });

    it("should return 400 for missing name", async () => {
        const res = await request(app)
            .post("/api/auth/register")
            .send({ email: "test@example.com", password: "TestPass1" });
        expect(res.status).toBe(400);
    });
});

// ─── Login ───────────────────────────────────────────────────────────────────

describe("POST /api/auth/login", () => {
    // Create user once — afterEach clears collections, so we re-create before each test
    beforeEach(async () => {
        const User = mongoose.model("User");
        const exists = await User.findOne({ email: "login@example.com" });
        if (!exists) {
            await request(app).post("/api/auth/register").send({
                name: "Login Test",
                email: "login@example.com",
                password: "LoginPass1",
            });
        }
    });

    it("should login with valid credentials and return token", async () => {
        const res = await request(app)
            .post("/api/auth/login")
            .send({ email: "login@example.com", password: "LoginPass1" });
        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.token).toBeDefined();
    });

    it("should return 401 for wrong password", async () => {
        const res = await request(app)
            .post("/api/auth/login")
            .send({ email: "login@example.com", password: "WrongPass1" });
        expect(res.status).toBe(401);
        expect(res.body.success).toBe(false);
    });

    it("should return 401 for non-existent email", async () => {
        const res = await request(app)
            .post("/api/auth/login")
            .send({ email: "nobody@example.com", password: "SomePass1" });
        expect(res.status).toBe(401);
    });

    it("should deny login for deactivated account", async () => {
        const User = mongoose.model("User");
        await User.findOneAndUpdate(
            { email: "login@example.com" },
            { isActive: false }
        );
        const res = await request(app)
            .post("/api/auth/login")
            .send({ email: "login@example.com", password: "LoginPass1" });
        expect(res.status).toBe(403);
    });
});

// ─── GET /api/auth/me ────────────────────────────────────────────────────────

describe("GET /api/auth/me", () => {
    let token;

    // Re-register before each test since afterEach clears all users
    beforeEach(async () => {
        const User = mongoose.model("User");
        const exists = await User.findOne({ email: "me@example.com" });
        if (!exists) {
            const res = await request(app).post("/api/auth/register").send({
                name: "Me Test",
                email: "me@example.com",
                password: "MePass123",
            });
            token = res.body.token;
        }
    });

    it("should return current user profile with valid token", async () => {
        const res = await request(app)
            .get("/api/auth/me")
            .set("Authorization", `Bearer ${token}`);
        expect(res.status).toBe(200);
        expect(res.body.user.email).toBe("me@example.com");
    });

    it("should return 401 without a token", async () => {
        const res = await request(app).get("/api/auth/me");
        expect(res.status).toBe(401);
    });

    it("should return 401 with a malformed token", async () => {
        const res = await request(app)
            .get("/api/auth/me")
            .set("Authorization", "Bearer thisisnotavalidtoken");
        expect(res.status).toBe(401);
    });
});
