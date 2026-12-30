import { Request, Response } from 'express';
import { ZodError } from 'zod';
import { claimService } from '../services/claim.service';
import { claimRecipientService } from '../services/claim-recipient.service';
import { authorizedAgentService } from '../services/authorized-agent.service';
import { featureFlagService } from '../services/feature-flag.service';
import {
  addAttachmentsSchema,
  authorizedAgentSchema,
  claimFormSchema,
  createClaimMessageSchema,
  listClaimMessagesQuerySchema,
  listClaimsQuerySchema,
  recipientSchema,
  updateAuthorizedAgentSchema,
  assignClaimAgentSchema,
  updateClaimSchema,
  updateClaimStatusSchema,
  updateRecipientSchema,
} from '../validators/claim.validator';
import { HttpError } from '../utils/http-error';
import { signAttachmentAccess } from '../utils/attachment-token';

function fieldErrors(error: ZodError) {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.length ? issue.path.join('.') : 'body';
    if (!errors[key]) errors[key] = issue.message;
  }
  return errors;
}

function validationSummary(errors: Record<string, string>) {
  const fields = Object.keys(errors);
  const details = fields.map((field) => `${field}: ${errors[field]}`).join('; ');
  return `Validation failed (${fields.length} field${fields.length === 1 ? '' : 's'}). ${details}`;
}

function handleError(res: Response, error: unknown, fallback: string) {
  if (error instanceof ZodError) {
    const errors = fieldErrors(error);
    return res.status(400).json({
      success: false,
      error: validationSummary(errors),
      errors,
    });
  }

  if (error instanceof HttpError) {
    return res.status(error.statusCode).json({
      success: false,
      error: error.message,
      errors: error.errors,
      ...(error.code ? { code: error.code } : {}),
      ...(error.currentAgent !== undefined ? { currentAgent: error.currentAgent } : {}),
    });
  }

  const err = error as { statusCode?: number; message?: string };
  return res.status(err.statusCode || 500).json({
    success: false,
    error: err.message || fallback,
  });
}

function publicBase(req: Request) {
  const host = req.get('x-forwarded-host') || req.get('host');
  const proto = req.get('x-forwarded-proto') || req.protocol;
  return `${proto}://${host}`;
}

function contentDisposition(fileName: string) {
  const fallback = fileName.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, '');
  return `inline; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

function withAttachmentUrls<T extends { attachments?: Array<{ id: string }> }>(claim: T, req: Request) {
  if (!claim.attachments) return claim;
  const host = publicBase(req);
  return {
    ...claim,
    attachments: claim.attachments.map((file) => {
      const { token, expiresAt } = signAttachmentAccess({
        attachmentId: file.id,
        userId: req.user!.id,
      });
      return {
        ...file,
        url: `${host}/api/claims/attachments/${file.id}/download?token=${encodeURIComponent(token)}`,
        urlExpiresAt: expiresAt.toISOString(),
      };
    }),
  };
}

export class ClaimController {
  async list(req: Request, res: Response) {
    try {
      const query = listClaimsQuerySchema.parse(req.query);
      const mode = claimService.isArts(req.user!) ? 'arts' : 'mine';
      const result = await claimService.list(req.user!, query, mode);
      if (result.kind === 'mine') {
        return res.json({ success: true, data: result.items, nextCursor: result.nextCursor });
      }
      res.json({
        success: true,
        data: result.items.map((claim) => withAttachmentUrls(claim, req)),
        count: result.total,
        page: result.page,
        pageSize: result.pageSize,
        totalPages: result.totalPages,
      });
    } catch (error) {
      handleError(res, error, 'Failed to fetch claims');
    }
  }

  async getById(req: Request, res: Response) {
    try {
      const claim = await claimService.getById(req.params.id, req.user!);
      res.json({ success: true, data: withAttachmentUrls(claim, req) });
    } catch (error) {
      handleError(res, error, 'Failed to fetch claim');
    }
  }

  async listTypes(_req: Request, res: Response) {
    try {
      const types = await claimService.listTypes();
      res.json({ success: true, data: types });
    } catch (error) {
      handleError(res, error, 'Failed to fetch claim types');
    }
  }

  async create(req: Request, res: Response) {
    try {
      const payload = claimFormSchema.parse(req.body);
      const headerKey = req.header('Idempotency-Key') || undefined;
      const claim = await claimService.create(payload, req.user!, headerKey);
      res.status(201).json({
        success: true,
        data: withAttachmentUrls(claim, req),
        message: 'Claim submitted successfully',
      });
    } catch (error) {
      handleError(res, error, 'Failed to create claim');
    }
  }

  async update(req: Request, res: Response) {
    try {
      const payload = updateClaimSchema.parse(req.body);
      const claim = await claimService.update(req.params.id, payload, req.user!);
      res.json({ success: true, data: withAttachmentUrls(claim, req), message: 'Claim updated successfully' });
    } catch (error) {
      handleError(res, error, 'Failed to update claim');
    }
  }

  async assignAgent(req: Request, res: Response) {
    try {
      const payload = assignClaimAgentSchema.parse(req.body);
      const claim = await claimService.assignAgent(req.params.id, payload, req.user!);
      res.json({
        success: true,
        data: withAttachmentUrls(claim, req),
        message: 'Claim agent assigned successfully',
      });
    } catch (error) {
      handleError(res, error, 'Failed to assign claim agent');
    }
  }

  async updateStatus(req: Request, res: Response) {
    try {
      const payload = updateClaimStatusSchema.parse(req.body);
      const claim = await claimService.updateStatus(req.params.id, payload, req.user!);
      res.json({
        success: true,
        data: withAttachmentUrls(claim, req),
        message: 'Claim status updated successfully',
      });
    } catch (error) {
      handleError(res, error, 'Failed to update claim status');
    }
  }

  async addAttachments(req: Request, res: Response) {
    try {
      const uploaded = req.files;
      const files = Array.isArray(uploaded) ? uploaded : [];
      if (files.length > 0) {
        const claim = await claimService.addUploadedFiles(req.params.id, files, req.user!);
        return res.status(201).json({
          success: true,
          data: withAttachmentUrls(claim, req),
          message: 'Attachments added successfully',
        });
      }
      const { attachments } = addAttachmentsSchema.parse(req.body);
      const claim = await claimService.addAttachments(req.params.id, attachments, req.user!);
      res.status(201).json({
        success: true,
        data: withAttachmentUrls(claim, req),
        message: 'Attachments added successfully',
      });
    } catch (error) {
      handleError(res, error, 'Failed to add attachments');
    }
  }

  async signedUrl(req: Request, res: Response) {
    try {
      const data = await claimService.signedAttachmentUrl(
        req.params.id,
        req.params.attachmentId,
        req.user!,
        publicBase(req)
      );
      res.json({ success: true, data });
    } catch (error) {
      handleError(res, error, 'Failed to sign attachment URL');
    }
  }

  async download(req: Request, res: Response) {
    try {
      const token = String(req.query.token || '');
      const { attachment, file } = await claimService.readAttachment(req.params.attachmentId, token);
      if (file) {
        const type = attachment.mimeType || file.contentType || 'application/octet-stream';
        res.setHeader('Content-Type', type);
        res.setHeader('Content-Disposition', contentDisposition(attachment.name));
        res.setHeader('Content-Length', String(file.data.length));
        res.setHeader('Cache-Control', 'private, max-age=60');
        return res.send(file.data);
      }
      if (!attachment.url) {
        throw new HttpError('Attachment file is not available', 404);
      }
      res.redirect(attachment.url);
    } catch (error) {
      handleError(res, error, 'Failed to download attachment');
    }
  }

  async removeAttachment(req: Request, res: Response) {
    try {
      const claim = await claimService.removeAttachment(
        req.params.id,
        req.params.attachmentId,
        req.user!
      );
      res.json({
        success: true,
        data: withAttachmentUrls(claim, req),
        message: 'Attachment removed successfully',
      });
    } catch (error) {
      handleError(res, error, 'Failed to remove attachment');
    }
  }

  async remove(req: Request, res: Response) {
    try {
      await claimService.remove(req.params.id, req.user!);
      res.json({ success: true, message: 'Claim deleted successfully' });
    } catch (error) {
      handleError(res, error, 'Failed to delete claim');
    }
  }

  async listMessages(req: Request, res: Response) {
    try {
      const query = listClaimMessagesQuerySchema.parse(req.query);
      const result = await claimService.listMessages(req.params.id, req.user!, query);
      res.json({
        success: true,
        data: result.items,
        count: result.items.length,
        hasMore: result.hasMore,
        nextCursor: result.nextCursor,
      });
    } catch (error) {
      handleError(res, error, 'Failed to fetch claim messages');
    }
  }

  async createMessage(req: Request, res: Response) {
    try {
      const payload = createClaimMessageSchema.parse(req.body);
      const data = await claimService.sendMessage(req.params.id, req.user!, payload.body);
      res.status(201).json({ success: true, data });
    } catch (error) {
      handleError(res, error, 'Failed to send claim message');
    }
  }

  async listAgents(req: Request, res: Response) {
    try {
      const activeOnly = String(req.query.active ?? '').toLowerCase() === 'true';
      const data = await authorizedAgentService.list(req.user!, activeOnly);
      res.json({ success: true, data, count: data.length });
    } catch (error) {
      handleError(res, error, 'Failed to fetch authorized agents');
    }
  }

  async createAgent(req: Request, res: Response) {
    try {
      const payload = authorizedAgentSchema.parse(req.body);
      const data = await authorizedAgentService.create(req.user!, payload);
      res.status(201).json({ success: true, data });
    } catch (error) {
      handleError(res, error, 'Failed to create authorized agent');
    }
  }

  async updateAgent(req: Request, res: Response) {
    try {
      const payload = updateAuthorizedAgentSchema.parse(req.body);
      const data = await authorizedAgentService.update(req.user!, req.params.id, payload);
      res.json({ success: true, data });
    } catch (error) {
      handleError(res, error, 'Failed to update authorized agent');
    }
  }

  async listRejectedInbound(req: Request, res: Response) {
    try {
      const data = await authorizedAgentService.listRejected(req.user!);
      res.json({ success: true, data, count: data.length });
    } catch (error) {
      handleError(res, error, 'Failed to fetch rejected inbound email');
    }
  }

  async listRecipients(req: Request, res: Response) {
    try {
      const airlineId = req.query.airlineId ? String(req.query.airlineId) : undefined;
      const data = await claimRecipientService.list(req.user!, airlineId);
      res.json({ success: true, data, count: data.length });
    } catch (error) {
      handleError(res, error, 'Failed to fetch recipients');
    }
  }

  async createRecipient(req: Request, res: Response) {
    try {
      const payload = recipientSchema.parse(req.body);
      const data = await claimRecipientService.create(req.user!, payload);
      res.status(201).json({ success: true, data });
    } catch (error) {
      handleError(res, error, 'Failed to create recipient');
    }
  }

  async updateRecipient(req: Request, res: Response) {
    try {
      const payload = updateRecipientSchema.parse(req.body);
      const data = await claimRecipientService.update(req.user!, req.params.id, payload);
      res.json({ success: true, data });
    } catch (error) {
      handleError(res, error, 'Failed to update recipient');
    }
  }

  async deleteRecipient(req: Request, res: Response) {
    try {
      const data = await claimRecipientService.remove(req.user!, req.params.id);
      res.json({
        success: true,
        data,
        message: data.lastRecipientRemoved
          ? 'Last recipient removed. This airline will not receive claim notices.'
          : 'Recipient deleted successfully',
      });
    } catch (error) {
      handleError(res, error, 'Failed to delete recipient');
    }
  }

  async getFeatureFlag(_req: Request, res: Response) {
    try {
      const data = await featureFlagService.getClaimsEnabled();
      res.json({ success: true, data });
    } catch (error) {
      handleError(res, error, 'Failed to fetch feature flag');
    }
  }

  async setFeatureFlag(req: Request, res: Response) {
    try {
      const enabled = Boolean(req.body?.enabled);
      const data = await featureFlagService.setClaimsEnabled(req.user!, enabled);
      res.json({ success: true, data });
    } catch (error) {
      handleError(res, error, 'Failed to update feature flag');
    }
  }
}
