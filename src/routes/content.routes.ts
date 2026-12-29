import { Router } from 'express';
import { ContentController } from '../controllers/content.controller';
import { authenticate } from '../middleware/auth';
import { requireEditor } from '../middleware/rbac';
import { enforceTenantIsolation } from '../middleware/tenant';

const router = Router();
const contentController = new ContentController();

// All routes require authentication
router.use(authenticate);

/**
 * @openapi
 * /api/contents/sections/{sectionId}:
 *   get:
 *     tags: [Contents]
 *     summary: List contents for a section
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: sectionId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: includeInactive
 *         schema: { type: boolean }
 */
router.get('/sections/:sectionId', (req, res) =>
  contentController.getAll(req, res)
);

/**
 * @openapi
 * /api/contents/sections/{sectionId}/contents:
 *   post:
 *     tags: [Contents]
 *     summary: Create content in a section
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: sectionId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [title, type, content, order]
 *             properties:
 *               title: { type: string, example: Before start }
 *               type: { type: string, enum: [TEXT, IMAGE, VIDEO, PDF, AUDIO], example: TEXT }
 *               content: { type: string, example: Check the parking brake. }
 *               order: { type: integer, example: 1 }
 *               metadata: { type: object, nullable: true }
 */
router.post('/sections/:sectionId/contents', requireEditor, enforceTenantIsolation, (req, res) =>
  contentController.create(req, res)
);

/**
 * @openapi
 * /api/contents/{id}:
 *   get:
 *     tags: [Contents]
 *     summary: Get content by id
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *   put:
 *     tags: [Contents]
 *     summary: Update content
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
 *               title: { type: string }
 *               type: { type: string, enum: [TEXT, IMAGE, VIDEO, PDF, AUDIO] }
 *               content: { type: string }
 *               order: { type: integer }
 *               metadata: { type: object, nullable: true }
 *               active: { type: boolean }
 *   delete:
 *     tags: [Contents]
 *     summary: Delete content
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 */
router.get('/:id',  (req, res) =>
  contentController.getById(req, res)
);
router.put('/:id', requireEditor, enforceTenantIsolation, (req, res) =>
  contentController.update(req, res)
);
router.delete('/:id', requireEditor, enforceTenantIsolation, (req, res) =>
  contentController.delete(req, res)
);

export default router;