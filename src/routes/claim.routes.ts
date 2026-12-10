import { Router } from 'express';
import { ClaimController } from '../controllers/claim.controller';
import { authenticate } from '../middleware/auth';
import { enforceTenantIsolation } from '../middleware/tenant';
import { requireSuperAdmin } from '../middleware/rbac';

const router = Router();
const claimController = new ClaimController();

router.use(authenticate);
router.use(enforceTenantIsolation);

/**
 * @openapi
 * /api/claims:
 *   get:
 *     tags:
 *       - Claims
 *     summary: List claims
 *     description: >
 *       Paginated list for the authenticated tenant. VIEWER sees only their own claims.
 *       Airline ADMIN/EDITOR see all claims of their airline. SUPER_ADMIN sees all (optional airlineId filter).
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: status
 *         schema:
 *           $ref: '#/components/schemas/ClaimStatus'
 *       - in: query
 *         name: type
 *         schema:
 *           $ref: '#/components/schemas/ClaimType'
 *       - in: query
 *         name: q
 *         schema:
 *           type: string
 *         description: Search by number, registration, reporter name or location
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *           minimum: 1
 *       - in: query
 *         name: pageSize
 *         schema:
 *           type: integer
 *           default: 20
 *           minimum: 1
 *           maximum: 100
 *       - in: query
 *         name: airlineId
 *         schema:
 *           type: string
 *           format: uuid
 *         description: SUPER_ADMIN only
 *     responses:
 *       200:
 *         description: Paginated claims
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ClaimListResponse'
 *       401:
 *         description: Unauthorized
 */
router.get('/', (req, res) => claimController.list(req, res));

/**
 * @openapi
 * /api/claims/{id}:
 *   get:
 *     tags:
 *       - Claims
 *     summary: Get claim by ID
 *     description: Returns form fields, attachments and the visible status timeline.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Claim found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ClaimResponse'
 *       403:
 *         description: Access denied
 *       404:
 *         description: Claim not found
 */
router.get('/:id', (req, res) => claimController.getById(req, res));

/**
 * @openapi
 * /api/claims:
 *   post:
 *     tags:
 *       - Claims
 *     summary: Submit a claim
 *     description: |
 *       Creates a claim from the Flutter form. Assigns `ARTS-YYYY-NNNNNN`, sets status `open`
 *       and records the event "Claim received". Sends acknowledgement email to the reporter.
 *
 *       **Required by type (in addition to common contact / date fields):**
 *       - **incident:** category, registration, aircraftType, description, damageOccurred, injuriesOccurred, authoritiesNotified; damageDescription if there was damage
 *       - **majorLoss:** category, registration, aircraftType, aircraftStatus, description, thirdPartyInvolved, authoritiesNotified; thirdPartyName if involved
 *       - **injuries:** injuredRole, numberInjured, severity, description, medicalAttention, authoritiesNotified; hospital if medical attention
 *       - **liability:** thirdPartyName, claimDamage, writtenClaim, legalAction, authoritiesNotified
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: header
 *         name: Idempotency-Key
 *         schema:
 *           type: string
 *         description: Replay-safe create. The same key returns the original claim.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ClaimForm'
 *           examples:
 *             incident:
 *               summary: Incident
 *               value:
 *                 type: incident
 *                 fullName: Carlos Mendoza
 *                 airline: American Airlines (AA)
 *                 email: carlos.mendoza@aa.example
 *                 phone: "+1 555 0100"
 *                 date: "2026-11-28"
 *                 time: "14:30"
 *                 location: MIA ramp
 *                 policyNumber: AV-2026-001234
 *                 category: Ground collision
 *                 registration: N723AV
 *                 aircraftType: Airbus A320
 *                 flightNumber: AA1234
 *                 flightPhase: Parked
 *                 description: Ground equipment contact
 *                 damageOccurred: true
 *                 damageDescription: Left winglet leading edge
 *                 injuriesOccurred: false
 *                 authoritiesNotified: false
 *                 attachments:
 *                   - name: winglet.jpg
 *                     sizeLabel: 1.2 MB
 *                     isPhoto: true
 *             majorLoss:
 *               summary: Major Loss
 *               value:
 *                 type: majorLoss
 *                 fullName: Carlos Mendoza
 *                 airline: American Airlines (AA)
 *                 email: carlos.mendoza@aa.example
 *                 phone: "+1 555 0100"
 *                 date: "2026-11-28"
 *                 time: "09:15"
 *                 location: BOG
 *                 category: Hull - serious damage
 *                 registration: N718AV
 *                 aircraftType: Airbus A320
 *                 aircraftStatus: Damaged - not airworthy
 *                 description: Serious hull damage after runway excursion
 *                 thirdPartyInvolved: false
 *                 authoritiesNotified: true
 *                 authorityRef: AAC-2026-88
 *             injuries:
 *               summary: Injuries
 *               value:
 *                 type: injuries
 *                 fullName: Carlos Mendoza
 *                 airline: American Airlines (AA)
 *                 email: carlos.mendoza@aa.example
 *                 phone: "+1 555 0100"
 *                 date: "2026-11-28"
 *                 time: "16:00"
 *                 location: MIA
 *                 injuredRole: Passenger
 *                 numberInjured: "1"
 *                 severity: Serious
 *                 description: Ankle injury during disembarkation
 *                 medicalAttention: true
 *                 hospital: Jackson Memorial
 *                 authoritiesNotified: false
 *             liability:
 *               summary: Liability
 *               value:
 *                 type: liability
 *                 fullName: Carlos Mendoza
 *                 airline: American Airlines (AA)
 *                 email: carlos.mendoza@aa.example
 *                 phone: "+1 555 0100"
 *                 date: "2026-11-28"
 *                 time: "11:00"
 *                 location: MIA cargo
 *                 thirdPartyName: Acme Logistics
 *                 thirdPartyType: Company
 *                 claimDamage: Damaged cargo pallets
 *                 amountClaimed: "15000"
 *                 writtenClaim: true
 *                 legalAction: false
 *                 authoritiesNotified: false
 *     responses:
 *       201:
 *         description: Claim submitted
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ClaimResponse'
 *       400:
 *         description: Missing or invalid fields
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ClaimValidationError'
 *       401:
 *         description: Unauthorized
 *       409:
 *         description: Idempotency key already used by another user
 */
router.post('/', (req, res) => claimController.create(req, res));

/**
 * @openapi
 * /api/claims/{id}:
 *   put:
 *     tags:
 *       - Claims
 *     summary: Update a claim
 *     description: >
 *       The reporter can edit while status is `open` or `awaitingYou`.
 *       Updating from `awaitingYou` moves the claim back to `inReview`.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ClaimForm'
 *     responses:
 *       200:
 *         description: Claim updated
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ClaimResponse'
 *       403:
 *         description: Claim can no longer be edited
 *       404:
 *         description: Claim not found
 */
router.put('/:id', (req, res) => claimController.update(req, res));

/**
 * @openapi
 * /api/claims/{id}/status:
 *   patch:
 *     tags:
 *       - Claims
 *     summary: Change claim status
 *     description: ARTS only (SUPER_ADMIN). Creates a timeline event. Internal notes are hidden from airline users.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ClaimStatusUpdate'
 *           example:
 *             status: inReview
 *             note: ARTS is evaluating the claim
 *             internal: false
 *     responses:
 *       200:
 *         description: Status updated
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ClaimResponse'
 *       403:
 *         description: Only ARTS can change status
 */
router.patch('/:id/status', requireSuperAdmin, (req, res) =>
  claimController.updateStatus(req, res)
);

/**
 * @openapi
 * /api/claims/{id}/attachments:
 *   post:
 *     tags:
 *       - Claims
 *     summary: Add attachments
 *     description: Metadata and URL only. Allowed for the reporter while `open` or `awaitingYou`, and always for ARTS.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ClaimAttachmentsBody'
 *           example:
 *             attachments:
 *               - name: estimate.pdf
 *                 sizeLabel: 240 KB
 *                 mimeType: application/pdf
 *                 isPhoto: false
 *                 url: https://example.com/estimate.pdf
 *     responses:
 *       201:
 *         description: Attachments added
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ClaimResponse'
 */
router.post('/:id/attachments', (req, res) => claimController.addAttachments(req, res));

/**
 * @openapi
 * /api/claims/{id}/attachments/{attachmentId}:
 *   delete:
 *     tags:
 *       - Claims
 *     summary: Remove an attachment
 *     description: Reporter can remove attachments only while the claim is `open`.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *       - in: path
 *         name: attachmentId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Attachment removed
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ClaimResponse'
 *       404:
 *         description: Attachment not found
 */
router.delete('/:id/attachments/:attachmentId', (req, res) =>
  claimController.removeAttachment(req, res)
);

/**
 * @openapi
 * /api/claims/{id}:
 *   delete:
 *     tags:
 *       - Claims
 *     summary: Delete a claim
 *     description: The reporter can delete only while status is `open`. SUPER_ADMIN can delete any claim.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Claim deleted
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Success'
 *       403:
 *         description: Only open claims can be deleted by the reporter
 *       404:
 *         description: Claim not found
 */
router.delete('/:id', (req, res) => claimController.remove(req, res));

export default router;
