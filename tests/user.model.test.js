process.env.NODE_ENV = "test";

const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const User = require("../src/models/User");

let mongoServer;

beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
});

afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
});

afterEach(async () => {
    await User.deleteMany({});
});

describe("User Model", () => {
    it("should create a user with valid data", async () => {
        const user = await User.create({
            name: "John Doe",
            email: "john@example.com",
            password: "SecurePass1",
            role: "customer",
        });
        expect(user._id).toBeDefined();
        expect(user.email).toBe("john@example.com");
        expect(user.role).toBe("customer");
        expect(user.isActive).toBe(true);
    });

    it("should hash password before saving", async () => {
        await User.create({
            name: "Jane",
            email: "jane@example.com",
            password: "PlainPass1",
        });
        const savedUser = await User.findOne({
            email: "jane@example.com",
        }).select("+password");
        expect(savedUser.password).not.toBe("PlainPass1");
        expect(savedUser.password).toMatch(/^\$2[ab]\$/);
    });

    it("should compare password correctly", async () => {
        await User.create({
            name: "Test",
            email: "test@example.com",
            password: "MyPassword1",
        });
        const fullUser = await User.findOne({
            email: "test@example.com",
        }).select("+password");
        expect(await fullUser.comparePassword("MyPassword1")).toBe(true);
        expect(await fullUser.comparePassword("WrongPassword1")).toBe(false);
    });

    it("should not return password in toSafeObject", async () => {
        const user = await User.create({
            name: "Safe",
            email: "safe@example.com",
            password: "SafePass1",
        });
        const safe = user.toSafeObject();
        expect(safe.password).toBeUndefined();
    });

    it("should fail without required fields", async () => {
        await expect(User.create({ name: "No Email" })).rejects.toThrow();
    });

    it("should enforce unique email", async () => {
        await User.create({
            name: "First",
            email: "unique@example.com",
            password: "Pass1234",
        });
        await expect(
            User.create({
                name: "Second",
                email: "unique@example.com",
                password: "Pass5678",
            })
        ).rejects.toThrow();
    });

    it("should set default role to customer", async () => {
        const user = await User.create({
            name: "Default Role",
            email: "role@example.com",
            password: "RolePass1",
        });
        expect(user.role).toBe("customer");
    });

    it("should reject invalid role", async () => {
        await expect(
            User.create({
                name: "Bad Role",
                email: "bad@example.com",
                password: "BadPass1",
                role: "superuser",
            })
        ).rejects.toThrow();
    });
});
