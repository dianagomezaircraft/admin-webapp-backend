import { Router } from 'express';
import { FavoritesController } from '../controllers/favorites.controller';
import { authenticate } from '../middleware/auth';
import { enforceTenantIsolation } from '../middleware/tenant';

const router = Router();
const favoritesController = new FavoritesController();

// All routes require authentication
router.use(authenticate);

/**
 * @openapi
 * /api/favorites:
 *   get:
 *     tags: [Favorites]
 *     summary: List favorited chapters for the current user
 *     security: [{ bearerAuth: [] }]
 */
router.get('/', (req, res) =>
  favoritesController.getAll(req, res)
);

/**
 * @openapi
 * /api/favorites/ids:
 *   get:
 *     tags: [Favorites]
 *     summary: List favorited chapter ids
 *     security: [{ bearerAuth: [] }]
 */
// NOTE: This route MUST be declared before /:chapterId to avoid
// Express matching "ids" as a chapterId param.
router.get('/ids', (req, res) =>
  favoritesController.getIds(req, res)
);

/**
 * @openapi
 * /api/favorites/{chapterId}:
 *   post:
 *     tags: [Favorites]
 *     summary: Add a chapter to favorites
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: chapterId
 *         required: true
 *         schema: { type: string, format: uuid }
 *   delete:
 *     tags: [Favorites]
 *     summary: Remove a chapter from favorites
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: chapterId
 *         required: true
 *         schema: { type: string, format: uuid }
 */
router.post('/:chapterId', enforceTenantIsolation, (req, res) =>
  favoritesController.add(req, res)
);
router.delete('/:chapterId', enforceTenantIsolation, (req, res) =>
  favoritesController.remove(req, res)
);

export default router;