import swaggerJsdoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';
import { Express } from 'express';
import path from 'path';

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'ARTS Admin Portal API',
      version: '1.0.0',
      description:
        'API for the multi-tenant ARTS platform: manuals, contacts and Claims Light (submit + track).',
      contact: {
        name: 'API Support',
        email: 'support@example.com',
      },
    },
    tags: [
      { name: 'Auth', description: 'Login, tokens and the current user' },
      { name: 'Claims', description: 'Claims Light: app + ARTS portal under /api/claims (role SUPER_ADMIN for inbox, status and recipients)' },
      { name: 'Airline', description: 'Airline tenants' },
      { name: 'Users', description: 'User management' },
      { name: 'Chapters', description: 'Manual chapters' },
      { name: 'Sections', description: 'Manual sections' },
      { name: 'Contents', description: 'Manual content items' },
      { name: 'Contacts', description: 'Contact groups and contacts' },
      { name: 'Search', description: 'Manual search' },
      { name: 'Templates', description: 'Chapter templates and forks' },
      { name: 'Favorites', description: 'Favorited chapters' },
      { name: 'Moodle', description: 'Moodle SSO' },
    ],
    servers: [
      {
        url: '/',
        description: 'Current host',
      },
      {
        url: 'https://admin-webapp-backend.onrender.com',
        description: 'Render',
      },
      {
        url: 'http://localhost:3001',
        description: 'Local development',
      },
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
        Error: {
          type: 'object',
          properties: {
            error: {
              type: 'string',
              example: 'Error message',
            },
          },
        },
        Success: {
          type: 'object',
          properties: {
            success: {
              type: 'boolean',
              example: true,
            },
            message: {
              type: 'string',
              example: 'Operation successful',
            },
          },
        },
        Airline: {
          type: 'object',
          properties: {
            id: {
              type: 'string',
              format: 'uuid',
            },
            name: {
              type: 'string',
            },
            code: {
              type: 'string',
              example: 'AA',
            },
            logo: {
              type: 'string',
              nullable: true,
            },
            branding: {
              type: 'object',
              nullable: true,
            },
            active: {
              type: 'boolean',
            },
            createdAt: {
              type: 'string',
              format: 'date-time',
            },
            updatedAt: {
              type: 'string',
              format: 'date-time',
            },
          },
        },
        User: {
          type: 'object',
          properties: {
            id: {
              type: 'string',
              format: 'uuid',
            },
            email: {
              type: 'string',
              format: 'email',
            },
            firstName: {
              type: 'string',
            },
            lastName: {
              type: 'string',
            },
            role: {
              type: 'string',
              enum: ['SUPER_ADMIN', 'ADMIN', 'EDITOR', 'VIEWER'],
            },
            active: {
              type: 'boolean',
            },
            airlineId: {
              type: 'string',
              format: 'uuid',
              nullable: true,
            },
            createdAt: {
              type: 'string',
              format: 'date-time',
            },
            updatedAt: {
              type: 'string',
              format: 'date-time',
            },
          },
        },
        Chapter: {
          type: 'object',
          properties: {
            id: {
              type: 'string',
              format: 'uuid',
            },
            title: {
              type: 'string',
            },
            description: {
              type: 'string',
              nullable: true,
            },
            order: {
              type: 'integer',
            },
            active: {
              type: 'boolean',
            },
            airlineId: {
              type: 'string',
              format: 'uuid',
            },
            createdAt: {
              type: 'string',
              format: 'date-time',
            },
            updatedAt: {
              type: 'string',
              format: 'date-time',
            },
          },
        },
        Section: {
          type: 'object',
          properties: {
            id: {
              type: 'string',
              format: 'uuid',
            },
            title: {
              type: 'string',
            },
            description: {
              type: 'string',
              nullable: true,
            },
            order: {
              type: 'integer',
            },
            active: {
              type: 'boolean',
            },
            chapterId: {
              type: 'string',
              format: 'uuid',
            },
            createdAt: {
              type: 'string',
              format: 'date-time',
            },
            updatedAt: {
              type: 'string',
              format: 'date-time',
            },
          },
        },
        Content: {
          type: 'object',
          properties: {
            id: {
              type: 'string',
              format: 'uuid',
            },
            title: {
              type: 'string',
            },
            type: {
              type: 'string',
              enum: ['TEXT', 'IMAGE', 'VIDEO', 'PDF', 'AUDIO'],
            },
            content: {
              type: 'string',
            },
            order: {
              type: 'integer',
            },
            active: {
              type: 'boolean',
            },
            sectionId: {
              type: 'string',
              format: 'uuid',
            },
            metadata: {
              type: 'object',
              nullable: true,
            },
            createdAt: {
              type: 'string',
              format: 'date-time',
            },
            updatedAt: {
              type: 'string',
              format: 'date-time',
            },
          },
        },
        ClaimType: {
          type: 'string',
          description: 'Matches Flutter ClaimType',
          enum: ['incident', 'major_loss', 'majorLoss', 'injuries', 'liability'],
        },
        ClaimStatus: {
          type: 'string',
          description: 'Matches Flutter ClaimStatus',
          enum: ['open', 'inReview', 'awaitingYou', 'settled', 'closed'],
        },
        ClaimAttachment: {
          type: 'object',
          required: ['name'],
          properties: {
            id: { type: 'string', format: 'uuid' },
            name: { type: 'string', example: 'winglet.jpg' },
            sizeLabel: { type: 'string', nullable: true, example: '1.2 MB' },
            mimeType: { type: 'string', nullable: true, example: 'image/jpeg' },
            url: {
              type: 'string',
              format: 'uri',
              nullable: true,
              description:
                'Present on claim responses. Short-lived download URL. Open it without Authorization. Expires after 15 minutes.',
            },
            urlExpiresAt: {
              type: 'string',
              format: 'date-time',
              nullable: true,
              description: 'When `url` stops working. Fetch the claim again to get a new URL.',
            },
            isPhoto: { type: 'boolean', default: false },
          },
        },
        ClaimEvent: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            fromVisibleStatus: {
              type: 'object',
              nullable: true,
              properties: {
                code: { type: 'string', example: 'received' },
                label: { type: 'string', example: 'Recibido' },
              },
            },
            toVisibleStatus: {
              type: 'object',
              properties: {
                code: { type: 'string', example: 'in_review' },
                label: { type: 'string', example: 'En revisión' },
              },
            },
            createdAt: { type: 'string', format: 'date-time' },
            createdBy: { type: 'string', nullable: true },
            fromStatus: { $ref: '#/components/schemas/ClaimStatus', nullable: true },
            toStatus: { $ref: '#/components/schemas/ClaimStatus' },
            title: { type: 'string', example: 'Claim received' },
            createdByUser: {
              type: 'object',
              nullable: true,
              description: 'Returned to ARTS only.',
            },
            assignedAgent: {
              type: 'object',
              nullable: true,
              description: 'Present on ARTS history when the event title is Agent assigned.',
              properties: {
                id: { type: 'string', format: 'uuid' },
                name: { type: 'string' },
              },
            },
          },
        },
        ClaimMessageStatus: {
          type: 'string',
          enum: ['sending', 'sent', 'delivered', 'failed'],
          example: 'delivered',
          description:
            'sending: the message was created and the email has not been accepted yet. sent: Resend accepted the email. delivered: Resend confirmed delivery. failed: the send failed or Resend reported a bounce or send failure. A delivered message does not move back to sent. Email replies received by the inbound webhook are stored as delivered.',
        },
        ClaimMessage: {
          type: 'object',
          required: ['id', 'direction', 'status', 'senderEmail', 'body', 'createdAt'],
          properties: {
            id: { type: 'string', format: 'uuid' },
            direction: {
              type: 'string',
              enum: ['inbound', 'outbound'],
              description: 'inbound is an ARTS agent reply. outbound is an email from the airline.',
            },
            status: { $ref: '#/components/schemas/ClaimMessageStatus' },
            senderEmail: { type: 'string', format: 'email' },
            body: { type: 'string', example: 'Gracias, lo reviso.' },
            createdAt: { type: 'string', format: 'date-time' },
          },
          example: {
            id: '5b0dd543-030d-4c86-b00c-f1ad041f7f53',
            direction: 'outbound',
            status: 'delivered',
            senderEmail: 'diana@admin.com',
            body: 'Gracias, lo reviso.',
            createdAt: '2026-12-29T20:00:00.000Z',
          },
        },
        ClaimMessageCreate: {
          type: 'object',
          required: ['body'],
          properties: {
            body: {
              type: 'string',
              minLength: 1,
              maxLength: 5000,
              example: 'We received the photos and will review them today.',
            },
          },
        },
        ClaimForm: {
          type: 'object',
          description: `
Submit body for POST /api/claims. A 400 response lists each missing or invalid field in \`errors\`.

**Always required (every type):** type, fullName, airline, email, phone, date (ISO date), time (HH:mm), location.

**Required by type (in addition to the common fields):**
- **incident:** category, registration, aircraftType, description, damageOccurred (boolean), injuriesOccurred (boolean), authoritiesNotified (boolean). If damageOccurred is true, damageDescription is also required.
- **majorLoss:** category, registration, aircraftType, aircraftStatus, description, thirdPartyInvolved (boolean), authoritiesNotified (boolean). If thirdPartyInvolved is true, thirdPartyName is also required.
- **injuries:** injuredRole, numberInjured, severity, description, medicalAttention (boolean), authoritiesNotified (boolean). If medicalAttention is true, hospital is also required.
- **liability:** thirdPartyName, claimDamage, writtenClaim (boolean), legalAction (boolean), authoritiesNotified (boolean).

**Optional for all types:** policyNumber, flightNumber, flightPhase, estimatedAmount, idempotencyKey (or header Idempotency-Key).
Upload the actual files after create with POST /api/claims/{id}/attachments (multipart field \`files\`).
**Required for SUPER_ADMIN only:** airlineId (UUID of the tenant). Airline users never send airlineId; it is taken from the token.

Boolean fields must be true or false, not strings. Empty strings on optional fields are treated as omitted.
          `.trim(),
          required: [
            'type',
            'fullName',
            'airline',
            'email',
            'phone',
            'date',
            'time',
            'location',
          ],
          properties: {
            type: { $ref: '#/components/schemas/ClaimType' },
            fullName: { type: 'string', example: 'Carlos Mendoza' },
            airline: { type: 'string', example: 'American Airlines (AA)', description: 'Display label from the user profile' },
            email: { type: 'string', format: 'email' },
            phone: { type: 'string', example: '+1 555 0100' },
            date: { type: 'string', format: 'date', example: '2026-11-28' },
            time: { type: 'string', pattern: '^([01]\\d|2[0-3]):[0-5]\\d$', example: '14:30' },
            location: { type: 'string', example: 'MIA ramp' },
            policyNumber: { type: 'string', nullable: true, example: 'AV-2026-001234' },
            category: { type: 'string', nullable: true, description: 'Required for incident and majorLoss' },
            registration: { type: 'string', nullable: true, description: 'Required for incident and majorLoss' },
            aircraftType: { type: 'string', nullable: true, description: 'Required for incident and majorLoss' },
            flightNumber: { type: 'string', nullable: true },
            flightPhase: { type: 'string', nullable: true, example: 'Parked' },
            aircraftStatus: { type: 'string', nullable: true, description: 'Required for majorLoss' },
            description: { type: 'string', nullable: true, description: 'Required for incident, majorLoss and injuries' },
            estimatedAmount: { type: 'string', nullable: true },
            damageOccurred: { type: 'boolean', nullable: true, description: 'Required for incident' },
            damageDescription: { type: 'string', nullable: true, description: 'Required when damageOccurred is true' },
            injuriesOccurred: { type: 'boolean', nullable: true, description: 'Required for incident' },
            injuriesText: { type: 'string', nullable: true },
            thirdPartyInvolved: { type: 'boolean', nullable: true, description: 'Required for majorLoss' },
            thirdPartyName: { type: 'string', nullable: true, description: 'Required for liability, or majorLoss if involved' },
            thirdPartyType: { type: 'string', nullable: true },
            thirdPartyContact: { type: 'string', nullable: true },
            theirInsurer: { type: 'string', nullable: true },
            authoritiesNotified: { type: 'boolean', nullable: true, description: 'Required for all types' },
            authorityRef: { type: 'string', nullable: true },
            injuredName: { type: 'string', nullable: true },
            injuredRole: { type: 'string', nullable: true, description: 'Required for injuries' },
            numberInjured: { type: 'string', nullable: true, description: 'Required for injuries' },
            severity: { type: 'string', nullable: true, description: 'Minor | Serious | Fatal. Required for injuries' },
            medicalAttention: { type: 'boolean', nullable: true, description: 'Required for injuries' },
            hospital: { type: 'string', nullable: true, description: 'Required when medicalAttention is true' },
            witnesses: { type: 'string', nullable: true },
            claimDamage: { type: 'string', nullable: true, description: 'Required for liability' },
            amountClaimed: { type: 'string', nullable: true },
            writtenClaim: { type: 'boolean', nullable: true, description: 'Required for liability' },
            legalAction: { type: 'boolean', nullable: true, description: 'Required for liability' },
            lawyer: { type: 'string', nullable: true },
            attachments: {
              type: 'array',
              items: { $ref: '#/components/schemas/ClaimAttachment' },
            },
            idempotencyKey: { type: 'string', nullable: true },
            airlineId: {
              type: 'string',
              format: 'uuid',
              nullable: true,
              description: 'Required when the caller is SUPER_ADMIN',
            },
          },
        },
        Claim: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            number: {
              type: 'string',
              example: 'IN-2026-001',
              description: 'Human claim reference {PREFIX}-{YYYY}-{SEQ}. Same value as claimReference.',
            },
            claimReference: {
              type: 'string',
              example: 'IN-2026-001',
              description:
                'Assigned on create. Prefix by type: incident IN, majorLoss ML, injuries IJ, liability LB. Year is UTC. Sequence is at least 3 digits (001, 012, 1000).',
            },
            type: { $ref: '#/components/schemas/ClaimType' },
            visibleStatus: {
              type: 'object',
              properties: {
                code: { type: 'string', example: 'received' },
                label: { type: 'string', example: 'Recibido' },
              },
            },
            status: {
              $ref: '#/components/schemas/ClaimStatus',
              description: 'Internal status. Returned to ARTS only.',
            },
            assignedTo: {
              type: 'object',
              nullable: true,
              description: 'Assigned ARTS agent with id and name, or null when the claim has no agent. Returned to ARTS only.',
              properties: {
                id: { type: 'string', format: 'uuid' },
                name: { type: 'string' },
                email: { type: 'string', format: 'email' },
              },
            },
            reportedAt: { type: 'string', format: 'date-time' },
            lossDate: { type: 'string', format: 'date-time' },
            registration: { type: 'string', nullable: true },
            aircraftType: { type: 'string', nullable: true },
            location: { type: 'string' },
            cause: { type: 'string', nullable: true, description: 'Maps to description' },
            damage: { type: 'string', nullable: true },
            reporterName: { type: 'string' },
            reporterEmail: { type: 'string', format: 'email' },
            fields: {
              type: 'object',
              additionalProperties: { type: 'string' },
              description: 'Flat map used by the mobile list/detail screens',
            },
            form: { $ref: '#/components/schemas/ClaimForm' },
            attachments: {
              type: 'array',
              items: { $ref: '#/components/schemas/ClaimAttachment' },
            },
            messages: {
              type: 'array',
              items: { $ref: '#/components/schemas/ClaimMessage' },
              description:
                'Conversation messages. Each item includes status: sending, sent, delivered or failed. Airline users only see messages for claims they submitted.',
            },
            unreadMessages: {
              type: 'integer',
              example: 2,
              description:
                'Unread messages for the current user. Does not count messages written by that user. GET /api/claims/{id} does not mark messages read; GET /api/claims/{id}/messages does, and only for the caller.',
            },
            events: {
              type: 'array',
              items: { $ref: '#/components/schemas/ClaimEvent' },
            },
            airline: { $ref: '#/components/schemas/Airline' },
            reporter: {
              type: 'object',
              properties: {
                id: { type: 'string', format: 'uuid' },
                firstName: { type: 'string' },
                lastName: { type: 'string' },
                email: { type: 'string', format: 'email' },
              },
            },
            createdAt: { type: 'string', format: 'date-time' },
            updatedAt: { type: 'string', format: 'date-time' },
          },
        },
        ClaimResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string' },
            data: { $ref: '#/components/schemas/Claim' },
          },
        },
        ClaimListResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            data: {
              type: 'array',
              items: { $ref: '#/components/schemas/Claim' },
            },
            count: { type: 'integer' },
            page: { type: 'integer' },
            pageSize: { type: 'integer' },
            totalPages: { type: 'integer' },
          },
        },
        ClaimStatusUpdate: {
          type: 'object',
          required: ['status', 'expectedStatus'],
          properties: {
            status: { $ref: '#/components/schemas/ClaimStatus' },
            expectedStatus: {
              $ref: '#/components/schemas/ClaimStatus',
              description:
                'Required. Must match the claim status you last read. If another user already changed it, the API returns 409 with the real currentStatus.',
            },
            note: {
              type: 'string',
              nullable: true,
              maxLength: 2000,
              description: 'Internal ARTS note. Never returned to airline clients.',
            },
          },
        },
        ClaimAttachmentsBody: {
          type: 'object',
          required: ['attachments'],
          properties: {
            attachments: {
              type: 'array',
              minItems: 1,
              items: { $ref: '#/components/schemas/ClaimAttachment' },
            },
          },
        },
        AuthorizedAgent: {
          type: 'object',
          required: ['email'],
          properties: {
            id: { type: 'string', format: 'uuid' },
            email: { type: 'string', format: 'email', example: 'agente.arts.2@aircraft-digital.com' },
            name: { type: 'string', nullable: true, example: 'Agente ARTS 2' },
            active: { type: 'boolean', default: true },
          },
        },
        ClaimAgentAssign: {
          type: 'object',
          required: ['agentId', 'expectedAgentId'],
          properties: {
            agentId: {
              type: 'string',
              format: 'uuid',
              example: '5179d533-e3f0-4415-90fa-8a93c31b149e',
              description: 'Active agent id from GET /api/claims/agents?active=true',
            },
            expectedAgentId: {
              type: 'string',
              format: 'uuid',
              nullable: true,
              example: 'ab608ac7-3178-48bb-bab4-49a4e20a12cf',
              description: 'Agent id last read from assignedTo.id. Send null when the claim has no agent.',
            },
          },
        },
        ClaimRecipient: {
          type: 'object',
          required: ['airlineId', 'email'],
          properties: {
            airlineId: {
              type: 'string',
              format: 'uuid',
              example: '69f8ff0e-4410-4a3d-b16b-f944ddd8868f',
              description: 'Required. Airline tenant that will receive claim notice emails.',
            },
            email: {
              type: 'string',
              format: 'email',
              example: 'claims@aa.com',
              description: 'Required. Must be unique per airline.',
            },
            name: { type: 'string', nullable: true, example: 'AA claims desk' },
            active: { type: 'boolean', default: true },
          },
        },
        ClaimValidationError: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            error: {
              type: 'string',
              example:
                'Validation failed (2 fields). description: description is required for an incident claim. Describe what happened; damageOccurred: damageOccurred is required for an incident claim. Send true or false',
            },
            errors: {
              type: 'object',
              additionalProperties: { type: 'string' },
              example: {
                description: 'description is required for an incident claim. Describe what happened',
                damageOccurred: 'damageOccurred is required for an incident claim. Send true or false',
              },
            },
          },
        },
      },
    },
    security: [
      {
        bearerAuth: [],
      },
    ],
  },
apis: [path.join(process.cwd(), 'src/routes/**/*.ts')],
};

const swaggerSpec = swaggerJsdoc(options) as {
  paths?: Record<string, Record<string, { responses?: Record<string, unknown> }>>;
};

// Swagger UI executes the request but hides the live response when an operation has no `responses`.
const httpMethods = new Set(['get', 'post', 'put', 'patch', 'delete']);
for (const pathItem of Object.values(swaggerSpec.paths || {})) {
  for (const [method, operation] of Object.entries(pathItem)) {
    if (!httpMethods.has(method) || !operation || typeof operation !== 'object') continue;
    if (!operation.responses || Object.keys(operation.responses).length === 0) {
      operation.responses = {
        '200': { description: 'Successful response' },
        default: { description: 'Error response' },
      };
    }
  }
}

export const setupSwagger = (app: Express) => {
  // Swagger UI
  app.use(
    '/api-docs',
    swaggerUi.serve,
    swaggerUi.setup(swaggerSpec, { swaggerOptions: { persistAuthorization: true } })
  );

  // JSON endpoint
  app.get('/api-docs.json', (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.send(swaggerSpec);
  });

  console.log('Swagger documentation available at /api-docs');
};

export default swaggerSpec;