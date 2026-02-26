require("dotenv").config();
const express = require("express");
const http = require("http");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");

const connectDB = require("./config/db");
const { setupSwagger } = require("./config/swagger");
const { initSocket } = require("./config/socket");
const rateLimiter = require("./middleware/rateLimiter");
const errorHandler = require("./middleware/errorHandler");
const logger = require("./utils/logger");

// Routes
const authRoutes = require("./routes/auth");
const userRoutes = require("./routes/users");
const ticketRoutes = require("./routes/tickets");
const reportRoutes = require("./routes/reports");

const app = express();
const server = http.createServer(app);

// Initialize Socket.io
initSocket(server);

// Connect to MongoDB only when not in test environment
// (tests manage their own in-memory connection)
if (process.env.NODE_ENV !== "test") {
    connectDB();
}

// Security & Utility Middleware
app.use(helmet());
app.use(
    cors({
        origin: process.env.CLIENT_URL || "*",
        credentials: true,
    })
);
app.use(
    morgan("combined", { stream: { write: (msg) => logger.http(msg.trim()) } })
);
app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: true }));

// Rate Limiting
app.use("/api/", rateLimiter);

// Swagger Docs
setupSwagger(app);

// Health Check
app.get("/health", (req, res) => {
    res.status(200).json({ status: "OK", timestamp: new Date().toISOString() });
});

// API Routes
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/tickets", ticketRoutes);
app.use("/api/reports", reportRoutes);

// 404 Handler
app.use((req, res) => {
    res.status(404).json({ success: false, message: "Route not found" });
});

// Global Error Handler
app.use(errorHandler);

const PORT = process.env.PORT || 3000;

// Only bind to a port when run directly (not when imported by tests)
if (require.main === module) {
    server.listen(PORT, () => {
        logger.info(
            `TechSphere API running on port ${PORT} in ${process.env.NODE_ENV} mode`
        );
        logger.info(
            `Swagger docs available at http://localhost:${PORT}/api-docs`
        );
    });
}

module.exports = { app, server };
