import swaggerJsdoc from 'swagger-jsdoc';

const options: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'Smart Mobile Medical-Waste Collection & Segregation API',
      version: '1.0.0',
      description:
        'REST API for biomedical waste segregation (BMW Rules 2016), smart priority scheduling, OSRM/2-opt route optimization, append-only QR traceability, treatment facility workflows, analytics, and intelligence.'
    },
    servers: [
      {
        url: '/api/v1',
        description: 'API v1'
      }
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT'
        }
      }
    },
    security: [{ bearerAuth: [] }]
  },
  apis: ['./src/routes/*.ts']
};

export const swaggerSpec = swaggerJsdoc(options);
