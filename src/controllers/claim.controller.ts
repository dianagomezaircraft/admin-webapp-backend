import { Request, Response } from 'express';
import { ZodError } from 'zod';
import { claimService } from '../services/claim.service';
import {
  addAttachmentsSchema,
  claimFormSchema,
  listClaimsQuerySchema,
  updateClaimSchema,
  updateClaimStatusSchema,
} from '../validators/claim.validator';
import { HttpError } from '../utils/http-error';

function fieldErrors(error: ZodError) {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || 'form';
    if (!errors[key]) errors[key] = issue.message;
  }
  return errors;
}

function handleError(res: Response, error: unknown, fallback: string) {
  if (error instanceof ZodError) {
    return res.status(400).json({
      success: false,
      error: 'Validation failed',
      errors: fieldErrors(error),
    });
  }

  if (error instanceof HttpError) {
    return res.status(error.statusCode).json({
      success: false,
      error: error.message,
      errors: error.errors,
    });
  }

  const err = error as { statusCode?: number; message?: string };
  console.error(fallback, error);
  return res.status(err.statusCode || 500).json({
    success: false,
    error: err.message || fallback,
  });
}

export class ClaimController {
  async list(req: Request, res: Response) {
    try {
      const query = listClaimsQuerySchema.parse(req.query);
      const result = await claimService.list(req.user!, query);
      res.json({
        success: true,
        data: result.items,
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
      res.json({ success: true, data: claim });
    } catch (error) {
      handleError(res, error, 'Failed to fetch claim');
    }
  }

  async create(req: Request, res: Response) {
    try {
      const payload = claimFormSchema.parse(req.body);
      const headerKey = req.header('Idempotency-Key') || undefined;
      const claim = await claimService.create(payload, req.user!, headerKey);
      res.status(201).json({
        success: true,
        data: claim,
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
      res.json({
        success: true,
        data: claim,
        message: 'Claim updated successfully',
      });
    } catch (error) {
      handleError(res, error, 'Failed to update claim');
    }
  }

  async updateStatus(req: Request, res: Response) {
    try {
      const payload = updateClaimStatusSchema.parse(req.body);
      const claim = await claimService.updateStatus(req.params.id, payload, req.user!);
      res.json({
        success: true,
        data: claim,
        message: 'Claim status updated successfully',
      });
    } catch (error) {
      handleError(res, error, 'Failed to update claim status');
    }
  }

  async addAttachments(req: Request, res: Response) {
    try {
      const { attachments } = addAttachmentsSchema.parse(req.body);
      const claim = await claimService.addAttachments(req.params.id, attachments, req.user!);
      res.status(201).json({
        success: true,
        data: claim,
        message: 'Attachments added successfully',
      });
    } catch (error) {
      handleError(res, error, 'Failed to add attachments');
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
        data: claim,
        message: 'Attachment removed successfully',
      });
    } catch (error) {
      handleError(res, error, 'Failed to remove attachment');
    }
  }

  async remove(req: Request, res: Response) {
    try {
      await claimService.remove(req.params.id, req.user!);
      res.json({
        success: true,
        message: 'Claim deleted successfully',
      });
    } catch (error) {
      handleError(res, error, 'Failed to delete claim');
    }
  }
}
