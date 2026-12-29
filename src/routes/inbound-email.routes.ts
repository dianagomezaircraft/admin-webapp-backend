import { Router } from 'express';
import { InboundEmailController } from '../controllers/inbound-email.controller';

const router = Router();
const controller = new InboundEmailController();

/**
 * @openapi
 * /api/webhooks/inbound-email:
 *   post:
 *     tags: [Claims]
 *     summary: Resend inbound email webhook (no JWT)
 *     description: |
 *       Resend calls this when an agent replies to `claim-<id>-<signature>@REPLY_DOMAIN`.
 *       The Svix signature is required (`svix-id`, `svix-timestamp`, `svix-signature`).
 *       Point the Resend webhook to this URL with event `email.received`.
 *     security: []
 *     parameters:
 *       - in: header
 *         name: svix-id
 *         required: true
 *         schema: { type: string }
 *       - in: header
 *         name: svix-timestamp
 *         required: true
 *         schema: { type: string }
 *       - in: header
 *         name: svix-signature
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             description: Resend email.received payload. A request without a valid Svix signature returns 401.
 *     responses:
 *       200:
 *         description: Processed, duplicate, or ignored
 *       401:
 *         description: Invalid or missing Resend signature
 */
router.post('/inbound-email', (req, res) => controller.handle(req, res));

export default router;
