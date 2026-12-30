import { Request, Response } from 'express';
import { verifyResendWebhook } from '../utils/resend-webhook';
import { processInboundEmail } from '../services/inbound-email.service';
import { applyProviderDeliveryEvent } from '../services/message-delivery.service';

type InboundWebhookBody = {
  type?: string;
  data?: { email_id?: string; id?: string };
};

export class InboundEmailController {
  async handle(req: Request, res: Response) {
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
    const valid = Boolean(rawBody) &&
      verifyResendWebhook({
        rawBody: rawBody as Buffer,
        headers: req.headers as Record<string, unknown>,
      });
    if (!valid) {
      return res.status(401).json({ success: false, error: 'Invalid webhook signature' });
    }

    const body = req.body as InboundWebhookBody;
    if (body?.type && body.type !== 'email.received') {
      const emailId = body.data?.email_id;
      if (!emailId) return res.status(200).json({ success: true, ignored: true });
      try {
        const result = await applyProviderDeliveryEvent(emailId, body.type);
        return res.status(200).json({ success: true, ...result });
      } catch (error) {
        console.error('Delivery webhook error:', error);
        return res.status(500).json({
          success: false,
          error: error instanceof Error ? error.message : 'Failed to update message status',
        });
      }
    }

    const emailId = body?.data?.email_id || body?.data?.id;
    if (!emailId) {
      return res.status(400).json({ success: false, error: 'Missing email_id' });
    }

    try {
      const result = await processInboundEmail(emailId);
      return res.status(200).json({ success: true, ...result });
    } catch (error) {
      console.error('Inbound email error:', error);
      return res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to process inbound email',
      });
    }
  }
}
