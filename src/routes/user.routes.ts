import { Router } from 'express';
import { UserController } from '../controllers/user.controller';
import { authenticate } from '../middleware/auth';
import { requireAdmin } from '../middleware/rbac';

const router = Router();
const userController = new UserController();

// All routes require authentication
router.use(authenticate);

/**
 * @openapi
 * /api/users:
 *   get:
 *     tags: [Users]
 *     summary: List users
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: query
 *         name: airlineId
 *         schema: { type: string, format: uuid }
 *         description: SUPER_ADMIN only. Limits the list to one airline.
 *       - in: query
 *         name: includeInactive
 *         schema: { type: boolean }
 *   post:
 *     tags: [Users]
 *     summary: Create a user
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password, firstName, lastName, role]
 *             properties:
 *               email: { type: string, format: email, example: editor@aa.com }
 *               password: { type: string, format: password, example: Password1! }
 *               firstName: { type: string, example: Ana }
 *               lastName: { type: string, example: Perez }
 *               role: { type: string, enum: [SUPER_ADMIN, ADMIN, EDITOR, VIEWER], example: EDITOR }
 *               airlineId: { type: string, format: uuid, description: Required when SUPER_ADMIN creates a non-ARTS user. }
 *               active: { type: boolean, default: true }
 */
router.get('/', requireAdmin, (req, res) => 
  userController.getAll(req, res)
);
router.post('/', requireAdmin, (req, res) => 
  userController.create(req, res)
);

/**
 * @openapi
 * /api/users/{id}:
 *   get:
 *     tags: [Users]
 *     summary: Get a user by id
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *   put:
 *     tags: [Users]
 *     summary: Update a user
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
 *               email: { type: string, format: email }
 *               password: { type: string, format: password }
 *               firstName: { type: string }
 *               lastName: { type: string }
 *               role: { type: string, enum: [SUPER_ADMIN, ADMIN, EDITOR, VIEWER] }
 *               airlineId: { type: string, format: uuid }
 *               active: { type: boolean }
 *   delete:
 *     tags: [Users]
 *     summary: Deactivate a user
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 */
router.get('/:id', requireAdmin, (req, res) => 
  userController.getById(req, res)
);
router.put('/:id', requireAdmin, (req, res) => 
  userController.update(req, res)
);
router.delete('/:id', requireAdmin, (req, res) => 
  userController.delete(req, res)
);

export default router;