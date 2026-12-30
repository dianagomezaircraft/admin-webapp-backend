import { Router } from 'express';
import { InboundEmailController } from '../controllers/inbound-email.controller';

const router = Router();
const controller = new InboundEmailController();

/**
 * @openapi
 * /api/webhooks/inbound-email:
 *   post:
 *     tags: [Claims]
 *     summary: Resend webhook for inbound replies and message delivery status (no JWT)
 *     description: |
 *       Resend calls this URL. The Svix signature is required (`svix-id`, `svix-timestamp`, `svix-signature`).
 *       A request without a valid signature returns 401. Swagger Try it out cannot sign the payload, so a manual call from here returns 401.
 *
 *       Enable these events on the same webhook:
 *       - `email.received`: stores an agent or airline reply as a claim message with status `delivered`.
 *       - `email.sent`: moves a message sent from the app from `sending` to `sent`.
 *       - `email.delivered`: moves that message to `delivered`.
 *       - `email.bounced` or `email.failed`: moves that message to `failed`, unless it is already `delivered`.
 *
 *       Delivery events are matched by `data.email_id` to the Resend id stored on the message.
 *       Events for emails that are not claim messages, such as the claim-created notification, return 200 with `updated: false`.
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
 *             required: [type, data]
 *             properties:
 *               type:
 *                 type: string
 *                 enum: [email.received, email.sent, email.delivered, email.bounced, email.failed]
 *                 example: email.delivered
 *               data:
 *                 type: object
 *                 properties:
 *                   email_id:
 *                     type: string
 *                     description: Resend email id. For delivery events this matches the sent claim message.
 *                     example: 4ef9a417-02e9-4d39-ad75-9611e0fcc33c
 *           examples:
 *             received:
 *               summary: Inbound reply
 *               value:
 *                 type: email.received
 *                 data:
 *                   email_id: 4ef9a417-02e9-4d39-ad75-9611e0fcc33c
 *             delivered:
 *               summary: Delivery confirmed
 *               value:
 *                 type: email.delivered
 *                 data:
 *                   email_id: 4ef9a417-02e9-4d39-ad75-9611e0fcc33c
 *     responses:
 *       200:
 *         description: Reply stored, delivery status updated, duplicate, or ignored
 *       400:
 *         description: email.received payload is missing email_id
 *       401:
 *         description: Invalid or missing Resend signature
 *       500:
 *         description: The inbound reply or the status update could not be processed
 */
router.post('/inbound-email', (req, res) => controller.handle(req, res));

export default router;
