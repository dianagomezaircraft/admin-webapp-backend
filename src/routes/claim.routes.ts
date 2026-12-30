import { NextFunction, Request, Response, Router } from 'express';
import multer from 'multer';
import { ClaimController } from '../controllers/claim.controller';
import { authenticate } from '../middleware/auth';
import { enforceTenantIsolation } from '../middleware/tenant';
import { requireArts } from '../middleware/rbac';

const router = Router();
const claimController = new ClaimController();
const attachmentUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 10 },
});

function receiveAttachmentFiles(req: Request, res: Response, next: NextFunction) {
  attachmentUpload.array('files', 10)(req, res, (error: unknown) => {
    if (!error) return next();
    const tooLarge = error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE';
    return res.status(400).json({
      success: false,
      error: tooLarge ? 'Each attachment must be 10 MB or smaller' : 'Could not read the uploaded files',
    });
  });
}

/**
 * @openapi
 * /api/claims/attachments/{attachmentId}/download:
 *   get:
 *     tags: [Claims]
 *     summary: Download an attachment with a short-lived signed token
 *     description: |
 *       Returns the file bytes. The token comes from the attachment `url` on the claim detail,
 *       or from GET /api/claims/{id}/attachments/{attachmentId}/url.
 *       Do not send Authorization. The URL expires after 15 minutes.
 *     security: []
 *     parameters:
 *       - in: path
 *         name: attachmentId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: token
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: File contents
 *         content:
 *           application/octet-stream:
 *             schema:
 *               type: string
 *               format: binary
 */
router.get('/attachments/:attachmentId/download', (req, res) =>
  claimController.download(req, res)
);

router.use(authenticate);
router.use(enforceTenantIsolation);

/**
 * @openapi
 * /api/claims/types:
 *   get:
 *     tags: [Claims]
 *     summary: List active claim types and field definitions
 *     description: Returns incident, major_loss, injuries and liability. Use `type` from this list when submitting a claim. `majorLoss` is also accepted.
 *     security: [{ bearerAuth: [] }]
 */
router.get('/types', (req, res) => claimController.listTypes(req, res));

/**
 * @openapi
 * /api/claims/recipients:
 *   get:
 *     tags: [Claims]
 *     summary: List notification recipients (ARTS only)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: query
 *         name: airlineId
 *         schema: { type: string, format: uuid }
 *         description: Optional. Limits the list to one airline.
 *   post:
 *     tags: [Claims]
 *     summary: Create a recipient (ARTS only)
 *     description: Required body fields are airlineId (UUID) and email. Duplicate email on the same airline returns 400.
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ClaimRecipient'
 *           example:
 *             airlineId: 69f8ff0e-4410-4a3d-b16b-f944ddd8868f
 *             email: claims@aa.com
 *             name: AA claims desk
 *             active: true
 */
router.get('/recipients', requireArts, (req, res) => claimController.listRecipients(req, res));
router.post('/recipients', requireArts, (req, res) => claimController.createRecipient(req, res));

/**
 * @openapi
 * /api/claims/recipients/{id}:
 *   put:
 *     tags: [Claims]
 *     summary: Update a notification recipient (ARTS only)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               airlineId: { type: string, format: uuid }
 *               email: { type: string, format: email }
 *               name: { type: string, nullable: true }
 *               active: { type: boolean }
 *           example:
 *             active: false
 *   delete:
 *     tags: [Claims]
 *     summary: Delete a notification recipient (ARTS only)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 */
router.put('/recipients/:id', requireArts, (req, res) =>
  claimController.updateRecipient(req, res)
);
router.delete('/recipients/:id', requireArts, (req, res) =>
  claimController.deleteRecipient(req, res)
);

/**
 * @openapi
 * /api/claims/agents:
 *   get:
 *     tags: [Claims]
 *     summary: List ARTS agent emails allowed to reply by inbound mail (ARTS only)
 *     description: Pass `active=true` to return only active agents. Airline users receive 403.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: query
 *         name: active
 *         schema: { type: boolean }
 *         description: When true, inactive agents are omitted.
 *   post:
 *     tags: [Claims]
 *     summary: Add an authorized ARTS agent email (ARTS only)
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/AuthorizedAgent'
 *           example:
 *             email: agente.arts.2@aircraft-digital.com
 *             name: Agente ARTS 2
 *             active: true
 */
router.get('/agents', requireArts, (req, res) => claimController.listAgents(req, res));
router.post('/agents', requireArts, (req, res) => claimController.createAgent(req, res));

/**
 * @openapi
 * /api/claims/agents/{id}:
 *   patch:
 *     tags: [Claims]
 *     summary: Update an authorized ARTS agent (ARTS only)
 *     description: Set `active` to false to deactivate an agent. Inactive agents cannot be assigned.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               email: { type: string, format: email }
 *               name: { type: string, nullable: true }
 *               active: { type: boolean }
 *           example:
 *             active: false
 */
router.patch('/agents/:id', requireArts, (req, res) => claimController.updateAgent(req, res));

/**
 * @openapi
 * /api/claims/inbound-rejected:
 *   get:
 *     tags: [Claims]
 *     summary: List inbound emails that were discarded (ARTS only)
 *     security: [{ bearerAuth: [] }]
 */
router.get('/inbound-rejected', requireArts, (req, res) =>
  claimController.listRejectedInbound(req, res)
);

/**
 * @openapi
 * /api/claims/{id}/messages:
 *   get:
 *     tags: [Claims]
 *     summary: List messages on a claim
 *     description: |
 *       Returns the newest messages first. Use `limit` and `before` to load older pages.
 *       `before` is the `nextCursor` from the previous response, or a message id from this claim.
 *       `hasMore` is true when older messages remain. Pages do not repeat messages.
 *       Inbound messages are ARTS agent replies. Outbound messages are emails from the airline reporter or another active user of that airline.
 *       Airline users only see messages for claims they can already open.
 *       Calling this endpoint marks the claim conversation as read for the current user only.
 *       Each message includes `status`.
 *       `sending` means the email has not been accepted yet.
 *       `sent` means Resend accepted it.
 *       `delivered` means Resend confirmed delivery, or the message arrived by inbound email.
 *       `failed` means the send failed, or Resend reported a bounce or send failure.
 *       Messages still in `sending` or `sent` are refreshed from Resend before this response is returned.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *         description: Claim UUID or reference, for example ML-2026-001
 *         example: 7ee00893-aa26-4d85-b1ef-ee8995725397
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 20, minimum: 1, maximum: 50 }
 *       - in: query
 *         name: before
 *         schema: { type: string }
 *         description: Cursor from `nextCursor`, or the id of the oldest message already loaded.
 *     responses:
 *       200:
 *         description: Newest messages first. Each item includes status.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/ClaimMessage'
 *                 count: { type: integer, example: 1 }
 *                 hasMore: { type: boolean, example: false }
 *                 nextCursor: { type: string, nullable: true, example: null }
 *             example:
 *               success: true
 *               count: 1
 *               hasMore: false
 *               nextCursor: null
 *               data:
 *                 - id: 5b0dd543-030d-4c86-b00c-f1ad041f7f53
 *                   direction: outbound
 *                   status: delivered
 *                   senderEmail: diana@admin.com
 *                   body: Gracias, lo reviso.
 *                   createdAt: '2026-12-29T20:00:00.000Z'
 *       401:
 *         description: Missing or invalid token
 *       403:
 *         description: Airline user cannot open this claim
 *       404:
 *         description: Claim not found
 *   post:
 *     tags: [Claims]
 *     summary: Send a message on a claim
 *     description: |
 *       Body: `{ "body": "message text" }`. `body` is required, 1 to 5000 characters.
 *       The message is created as `sending`, then emailed to the other side.
 *       An airline user sends an `outbound` message to the active claim recipients.
 *       ARTS sends an `inbound` message to the claim reporter.
 *       If Resend accepts the email, the response status is `sent`, or `delivered` if Resend already confirmed delivery.
 *       If there are no recipients, or Resend rejects the send, the message is stored as `failed` and still returned with 201.
 *       Later webhook events can move `sent` to `delivered` or `failed`.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *         description: Claim UUID or reference, for example ML-2026-001
 *         example: 7ee00893-aa26-4d85-b1ef-ee8995725397
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ClaimMessageCreate'
 *           example:
 *             body: We received the photos and will review them today.
 *     responses:
 *       201:
 *         description: Message stored. Read `data.status` for sending, sent, delivered or failed.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   $ref: '#/components/schemas/ClaimMessage'
 *             example:
 *               success: true
 *               data:
 *                 id: 8c1a2b3d-4e5f-6789-abcd-ef0123456789
 *                 direction: inbound
 *                 status: sent
 *                 senderEmail: admin@admin.com
 *                 body: We received the photos and will review them today.
 *                 createdAt: '2026-12-30T15:26:00.000Z'
 *       400:
 *         description: body is missing, empty, or longer than 5000 characters
 *       401:
 *         description: Missing or invalid token
 *       403:
 *         description: Airline user cannot open this claim
 *       404:
 *         description: Claim not found
 */
router.get('/:id/messages', (req, res) => claimController.listMessages(req, res));
router.post('/:id/messages', (req, res) => claimController.createMessage(req, res));

/**
 * @openapi
 * /api/claims:
 *   get:
 *     tags: [Claims]
 *     summary: List claims
 *     description: >
 *       Airline users get only their own claims (cursor pagination).
 *       ARTS (SUPER_ADMIN) gets the inbox of all airlines (page pagination and filters).
 *       ARTS can filter with assignedTo: an agent UUID returns only that agent's claims, and unassigned returns claims with no agent.
 *       assignedTo can be combined with estado, status, type, airlineId, dateFrom, dateTo and q.
 *       count, page, pageSize and totalPages use the same filters.
 *       Each ARTS claim includes assignedTo with id and name, or null when no agent is assigned.
 *       Airline users cannot use assignedTo and do not receive the agent.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: query
 *         name: airlineId
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: assignedTo
 *         schema: { type: string, example: unassigned }
 *         description: ARTS only. Agent UUID, or unassigned for claims with no agent.
 *       - in: query
 *         name: type
 *         schema: { $ref: '#/components/schemas/ClaimType' }
 *       - in: query
 *         name: status
 *         schema: { $ref: '#/components/schemas/ClaimStatus' }
 *       - in: query
 *         name: estado
 *         schema: { type: string, example: received }
 *       - in: query
 *         name: q
 *         schema: { type: string, example: IN-2026-001 }
 *         description: Claim number search. Also matches partial numbers.
 *       - in: query
 *         name: dateFrom
 *         description: Inclusive start of the date of incident (YYYY-MM-DD)
 *         schema: { type: string, format: date }
 *       - in: query
 *         name: dateTo
 *         description: Inclusive end of the date of incident (YYYY-MM-DD)
 *         schema: { type: string, format: date }
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 1 }
 *       - in: query
 *         name: pageSize
 *         schema: { type: integer, default: 20 }
 *       - in: query
 *         name: cursor
 *         schema: { type: string }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 10 }
 *     responses:
 *       200:
 *         description: Claim list. ARTS responses include page, pageSize, count, totalPages and assignedTo on each claim.
 *       400:
 *         description: assignedTo is not an agent UUID or unassigned
 *       401:
 *         description: Missing or invalid token
 *       403:
 *         description: Claims module disabled, insufficient role, or airline user sent assignedTo
 */
router.get('/', (req, res) => claimController.list(req, res));

/**
 * @openapi
 * /api/claims/{id}:
 *   get:
 *     tags: [Claims]
 *     summary: Get a claim by UUID or claim reference (IN-2026-001)
 *     description: |
 *       Airline clients receive visibleStatus only. ARTS also receives internal status, transitions and notes.
 *       Each attachment includes `url` and `urlExpiresAt`. Open `url` directly to display or download the file.
 *       That URL needs no Authorization header and expires after 15 minutes. Request the claim again to get a fresh URL.
 *       `unreadMessages` is the number of messages on this claim that the current user has not read and did not write. Opening the claim does not clear it. Call GET /api/claims/{id}/messages to mark the conversation read for that user.
 *       Each item in `messages` includes `status`: `sending`, `sent`, `delivered` or `failed`.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *         description: Claim UUID or reference, for example ML-2026-001
 *         example: 7ee00893-aa26-4d85-b1ef-ee8995725397
 *     responses:
 *       200:
 *         description: Claim detail
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ClaimResponse'
 */
router.get('/:id', (req, res) => claimController.getById(req, res));

/**
 * @openapi
 * /api/claims:
 *   post:
 *     tags: [Claims]
 *     summary: Submit a claim
 *     description: |
 *       **Common required fields:** type, fullName, airline, email, phone, date, time, location.
 *
 *       **incident also requires:** category, registration, aircraftType, description, damageOccurred, injuriesOccurred, authoritiesNotified
 *       (and damageDescription if damageOccurred is true).
 *
 *       **majorLoss also requires:** category, registration, aircraftType, aircraftStatus, description, thirdPartyInvolved, authoritiesNotified
 *       (and thirdPartyName if thirdPartyInvolved is true).
 *
 *       **injuries also requires:** injuredRole, numberInjured, severity, description, medicalAttention, authoritiesNotified
 *       (and hospital if medicalAttention is true).
 *
 *       **liability also requires:** thirdPartyName, claimDamage, writtenClaim, legalAction, authoritiesNotified.
 *
 *       Invalid or incomplete bodies return 400 with `error` (summary in English) and `errors` (map of field → reason).
 *       SUPER_ADMIN must also send airlineId.
 *       Upload files after the claim exists with POST /api/claims/{id}/attachments. JSON `attachments` only stores metadata, not the file.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: header
 *         name: Idempotency-Key
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ClaimForm'
 *           example:
 *             type: majorLoss
 *             fullName: Laura Gomez
 *             airline: American Airlines
 *             email: laura.gomez@aa.com
 *             phone: "+1 305 555 0148"
 *             date: "2026-12-20"
 *             time: "14:35"
 *             location: Miami International Airport, runway 8R
 *             category: Hull - serious damage
 *             registration: N123AA
 *             aircraftType: Boeing 737-800
 *             aircraftStatus: Damaged - not airworthy
 *             description: Right main gear collapsed on landing.
 *             thirdPartyInvolved: false
 *             authoritiesNotified: true
 */
router.post('/', (req, res) => claimController.create(req, res));

/**
 * @openapi
 * /api/claims/{id}:
 *   put:
 *     tags: [Claims]
 *     summary: Update a claim
 *     description: The reporter may edit only while status is open or awaitingYou. ARTS may edit in any status.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *         example: 7ee00893-aa26-4d85-b1ef-ee8995725397
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ClaimForm'
 *           example:
 *             description: Updated description after the first review.
 *   delete:
 *     tags: [Claims]
 *     summary: Delete a claim
 *     description: The reporter may delete only while status is open. ARTS may delete in any status.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *         example: 7ee00893-aa26-4d85-b1ef-ee8995725397
 */
router.put('/:id', (req, res) => claimController.update(req, res));

/**
 * @openapi
 * /api/claims/{id}/status:
 *   patch:
 *     tags: [Claims]
 *     summary: Change status (ARTS only) with expectedStatus and optional internal note
 *     description: |
 *       Required: `status` (new value) and `expectedStatus` (current value you last read).
 *       Optional: `note` (internal, max 2000 characters, never returned to airline clients).
 *       Allowed transitions: open → inReview; inReview → awaitingYou | settled | closed;
 *       awaitingYou → inReview | settled | closed; settled → closed; closed has none.
 *       Wrong expectedStatus returns 409. Airline tokens return 403.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *         example: 7ee00893-aa26-4d85-b1ef-ee8995725397
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ClaimStatusUpdate'
 *           example:
 *             status: inReview
 *             expectedStatus: open
 *             note: Review started
 */
router.patch('/:id/status', requireArts, (req, res) => claimController.updateStatus(req, res));

/**
 * @openapi
 * /api/claims/{id}/agent:
 *   patch:
 *     tags: [Claims]
 *     summary: Assign an ARTS agent to a claim (ARTS only)
 *     description: |
 *       Body: `{ "agentId": "<uuid>", "expectedAgentId": "<uuid>" | null }`.
 *       `expectedAgentId` is the agent id last read, or null if the claim had no agent.
 *       Does not change claim status. Creates history event `Agent assigned` with `createdByUser` and `assignedAgent`.
 *       Assigning the same agent again does not create a second history event.
 *       Airline users receive 403. Missing claim returns 404.
 *       Unknown agent returns 422 with `code: AGENT_NOT_FOUND`. Inactive agent returns 422 with `code: AGENT_INACTIVE`.
 *       If another user changed the agent first, returns 409 with `currentAgent`.
 *       Airline claim responses omit `assignedTo` and the assignment event.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *         example: 7ee00893-aa26-4d85-b1ef-ee8995725397
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ClaimAgentAssign'
 *     responses:
 *       200:
 *         description: Claim with assignedTo
 *       403:
 *         description: Airline user
 *       404:
 *         description: Claim not found
 *       409:
 *         description: Agent changed. Response includes currentAgent.
 *       422:
 *         description: code AGENT_NOT_FOUND or AGENT_INACTIVE
 */
router.patch('/:id/agent', requireArts, (req, res) => claimController.assignAgent(req, res));

/**
 * @openapi
 * /api/claims/{id}/attachments:
 *   post:
 *     tags: [Claims]
 *     summary: Upload files for a claim
 *     description: |
 *       Send multipart/form-data with one or more files in the field `files` (max 10 files, 10 MB each).
 *       Allowed types: JPEG, PNG, WEBP, HEIC, GIF, PDF.
 *       A JSON body with attachment metadata is still accepted when no files are uploaded.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *         example: 7ee00893-aa26-4d85-b1ef-ee8995725397
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               files:
 *                 type: array
 *                 items:
 *                   type: string
 *                   format: binary
 */
router.post('/:id/attachments', receiveAttachmentFiles, (req, res) =>
  claimController.addAttachments(req, res)
);

/**
 * @openapi
 * /api/claims/{id}/attachments/{attachmentId}/url:
 *   get:
 *     tags: [Claims]
 *     summary: Request a short-lived signed download URL
 *     description: |
 *       Optional. The claim detail already includes `attachments[].url`.
 *       Returns `{ url, expiresAt }`. The URL expires after 15 minutes and is opened without Authorization.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *         example: 7ee00893-aa26-4d85-b1ef-ee8995725397
 *       - in: path
 *         name: attachmentId
 *         required: true
 *         schema: { type: string, format: uuid }
 */
router.get('/:id/attachments/:attachmentId/url', (req, res) => claimController.signedUrl(req, res));

/**
 * @openapi
 * /api/claims/{id}/attachments/{attachmentId}:
 *   delete:
 *     tags: [Claims]
 *     summary: Delete an attachment and its stored file
 *     description: The reporter may delete only while the claim is open. ARTS may delete in any status.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *         example: 7ee00893-aa26-4d85-b1ef-ee8995725397
 *       - in: path
 *         name: attachmentId
 *         required: true
 *         schema: { type: string, format: uuid }
 */
router.delete('/:id/attachments/:attachmentId', (req, res) =>
  claimController.removeAttachment(req, res)
);
router.delete('/:id', (req, res) => claimController.remove(req, res));

export default router;
