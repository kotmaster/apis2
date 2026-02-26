const swaggerJsdoc = require('swagger-jsdoc');
const swaggerUi = require('swagger-ui-express');

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'TechSphere Ticket Management API',
      version: '1.0.0',
      description: 'A comprehensive B2B SaaS ticket management API for TechSphere Solutions. Handles user authentication, ticket lifecycle management, and admin reporting.',
      contact: {
        name: 'TechSphere Support',
        email: 'support@techsphere.com',
      },
    },
    servers: [
      { url: 'http://localhost:5000', description: 'Development Server' },
      { url: 'https://api.techsphere.com', description: 'Production Server' },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
      schemas: {
        User: {
          type: 'object',
          properties: {
            _id: { type: 'string', example: '64a1b2c3d4e5f6789012' },
            name: { type: 'string', example: 'John Doe' },
            email: { type: 'string', example: 'john@example.com' },
            role: { type: 'string', enum: ['admin', 'agent', 'customer'], example: 'customer' },
            isActive: { type: 'boolean', example: true },
            createdAt: { type: 'string', format: 'date-time' },
          },
        },
        Ticket: {
          type: 'object',
          properties: {
            _id: { type: 'string' },
            title: { type: 'string', example: 'Login page not loading' },
            description: { type: 'string', example: 'The login page shows a blank screen after submitting credentials.' },
            status: { type: 'string', enum: ['open', 'in_progress', 'resolved', 'closed'], example: 'open' },
            priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'], example: 'high' },
            category: { type: 'string', example: 'Bug' },
            createdBy: { $ref: '#/components/schemas/User' },
            assignedTo: { $ref: '#/components/schemas/User' },
            comments: {
              type: 'array',
              items: { $ref: '#/components/schemas/Comment' },
            },
            resolvedAt: { type: 'string', format: 'date-time' },
            createdAt: { type: 'string', format: 'date-time' },
            updatedAt: { type: 'string', format: 'date-time' },
          },
        },
        Comment: {
          type: 'object',
          properties: {
            _id: { type: 'string' },
            message: { type: 'string', example: 'We are looking into this issue.' },
            author: { $ref: '#/components/schemas/User' },
            createdAt: { type: 'string', format: 'date-time' },
          },
        },
        Error: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            message: { type: 'string', example: 'An error occurred' },
            errors: { type: 'array', items: { type: 'object' } },
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  },
  apis: ['./src/routes/*.js'],
};

const setupSwagger = (app) => {
  const specs = swaggerJsdoc(options);
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(specs, {
    customCss: '.swagger-ui .topbar { display: none }',
    customSiteTitle: 'TechSphere API Docs',
  }));
};

module.exports = { setupSwagger };
