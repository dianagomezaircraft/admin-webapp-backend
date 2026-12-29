import { Router } from 'express';
import { ClaimController } from '../controllers/claim.controller';
import { authenticate } from '../middleware/auth';
import { requireArts } from '../middleware/rbac';

const router = Router();
const claimController = new ClaimController();

/**
 * @openapi
 * /api/feature-flags/claims:
 *   get:
 *     tags: [Claims]
 *     summary: Claims module feature flag (default off)
 *     security: [{ bearerAuth: [] }]
 *   patch:
 *     tags: [Claims]
 *     summary: Enable or disable the claims module (ARTS only)
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [enabled]
 *             properties:
 *               enabled:
 *                 type: boolean
 *                 example: true
 */
router.get('/claims', authenticate, (req, res) => claimController.getFeatureFlag(req, res));
router.patch('/claims', authenticate, requireArts, (req, res) =>
  claimController.setFeatureFlag(req, res)
);

export default router;
