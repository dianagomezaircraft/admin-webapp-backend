// routes/search.routes.ts
import { Router } from 'express';
import { SearchController } from '../controllers/search.controller';
import { authenticate } from '../middleware/auth';

const router = Router();
const searchController = new SearchController();

/**
 * @openapi
 * /api/search:
 *   get:
 *     tags: [Search]
 *     summary: Search chapters, sections and content
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: query
 *         name: q
 *         required: true
 *         schema: { type: string, example: emergency }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 50 }
 *       - in: query
 *         name: includeInactive
 *         schema: { type: boolean, default: false }
 */
router.get('/', authenticate, (req, res) => searchController.globalSearch(req, res));

/**
 * @openapi
 * /api/search/chapter/{chapterId}:
 *   get:
 *     tags: [Search]
 *     summary: Search inside one chapter
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: chapterId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: q
 *         required: true
 *         schema: { type: string, example: fire }
 */
router.get('/chapter/:chapterId', authenticate, (req, res) => searchController.searchInChapter(req, res));

export default router;