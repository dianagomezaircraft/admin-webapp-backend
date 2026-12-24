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
 *     responses:
 *       200:
 *         description: Processed, duplicate, or ignored
 *       401:
 *         description: Invalid or missing Resend signature
 */
router.post('/inbound-email', (req, res) => controller.handle(req, res));

export default router;
