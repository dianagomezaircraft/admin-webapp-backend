import { Router } from 'express';
import { TemplateController } from '../controllers/template.controller';
import { authenticate } from '../middleware/auth';
import { requireEditor, requireSuperAdmin } from '../middleware/rbac';

const router = Router();
const templateController = new TemplateController();

// All routes require authentication
router.use(authenticate);

/**
 * @openapi
 * /api/templates:
 *   get:
 *     tags: [Templates]
 *     summary: List templates
 *     security: [{ bearerAuth: [] }]
 */
router.get('/', requireEditor, (req, res) =>
  templateController.getAllTemplates(req, res)
);

/**
 * @openapi
 * /api/templates/chapters/{chapterId}/updates:
 *   get:
 *     tags: [Templates]
 *     summary: List pending template updates for a chapter
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: chapterId
 *         required: true
 *         schema: { type: string, format: uuid }
 */
router.get('/chapters/:chapterId/updates', requireEditor, (req, res) =>
  templateController.getPendingUpdates(req, res)
);

/**
 * @openapi
 * /api/templates/chapters/{chapterId}/check-updates:
 *   get:
 *     tags: [Templates]
 *     summary: Check whether a chapter has template updates
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: chapterId
 *         required: true
 *         schema: { type: string, format: uuid }
 */
router.get('/chapters/:chapterId/check-updates', requireEditor, (req, res) =>
  templateController.checkForUpdates(req, res)
);

/**
 * @openapi
 * /api/templates/updates/{updateId}/apply:
 *   post:
 *     tags: [Templates]
 *     summary: Apply a template update
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: updateId
 *         required: true
 *         schema: { type: string, format: uuid }
 */
router.post('/updates/:updateId/apply', requireEditor, (req, res) =>
  templateController.applyUpdate(req, res)
);

/**
 * @openapi
 * /api/templates/updates/{updateId}/reject:
 *   post:
 *     tags: [Templates]
 *     summary: Reject a template update
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: updateId
 *         required: true
 *         schema: { type: string, format: uuid }
 */
router.post('/updates/:updateId/reject', requireEditor, (req, res) =>
  templateController.rejectUpdate(req, res)
);

/**
 * @openapi
 * /api/templates/{chapterId}/mark-as-template:
 *   post:
 *     tags: [Templates]
 *     summary: Mark a chapter as a template (SUPER_ADMIN)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: chapterId
 *         required: true
 *         schema: { type: string, format: uuid }
 */
router.post('/:chapterId/mark-as-template', requireSuperAdmin, (req, res) =>
  templateController.markAsTemplate(req, res)
);

/**
 * @openapi
 * /api/templates/{templateId}/fork:
 *   post:
 *     tags: [Templates]
 *     summary: Fork a template to an airline
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: templateId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [targetAirlineId]
 *             properties:
 *               targetAirlineId: { type: string, format: uuid }
 */
router.post('/:templateId/fork', requireEditor, (req, res) =>
  templateController.forkTemplate(req, res)
);

/**
 * @openapi
 * /api/templates/{templateId}/forks:
 *   get:
 *     tags: [Templates]
 *     summary: List forks of a template
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: templateId
 *         required: true
 *         schema: { type: string, format: uuid }
 */
router.get('/:templateId/forks', requireEditor, (req, res) =>
  templateController.getTemplateForks(req, res)
);

/**
 * @openapi
 * /api/templates/{templateId}/sync-status:
 *   get:
 *     tags: [Templates]
 *     summary: Get template sync status (SUPER_ADMIN)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: templateId
 *         required: true
 *         schema: { type: string, format: uuid }
 */
router.get('/:templateId/sync-status', requireSuperAdmin, (req, res) =>
  templateController.getTemplateSyncStatus(req, res)
);

/**
 * @openapi
 * /api/templates/{templateId}/push-to-forks:
 *   post:
 *     tags: [Templates]
 *     summary: Push a template to outdated forks (SUPER_ADMIN)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: templateId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               forkIds:
 *                 type: array
 *                 items: { type: string, format: uuid }
 *                 description: Optional. When omitted, every outdated fork is updated.
 */
router.post('/:templateId/push-to-forks', requireSuperAdmin, (req, res) =>
  templateController.pushToAllForks(req, res)
);

export default router;