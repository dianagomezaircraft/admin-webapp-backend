// routes/contact.routes.ts
import { Router } from 'express';
import { ContactController } from '../controllers/contact.controller';
import { authenticate } from '../middleware/auth';
import { requireEditor } from '../middleware/rbac';
import { enforceTenantIsolation } from '../middleware/tenant';

const router = Router();
const contactController = new ContactController();

// All routes require authentication
router.use(authenticate);

// ============================================
// CONTACT GROUPS ROUTES
// ============================================

/**
 * @openapi
 * /api/contacts/groups:
 *   get:
 *     tags: [Contacts]
 *     summary: List contact groups
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: query
 *         name: includeInactive
 *         schema: { type: boolean }
 *   post:
 *     tags: [Contacts]
 *     summary: Create a contact group
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name]
 *             properties:
 *               name: { type: string, example: Operations }
 *               description: { type: string }
 *               order: { type: integer }
 *               active: { type: boolean, default: true }
 *               airlineId: { type: string, format: uuid, description: Required for SUPER_ADMIN. }
 */
router.get('/groups',  (req, res) =>
  contactController.getAllGroups(req, res)
);
router.post('/groups', requireEditor, enforceTenantIsolation, (req, res) =>
  contactController.createGroup(req, res)
);

/**
 * @openapi
 * /api/contacts/groups/{id}:
 *   get:
 *     tags: [Contacts]
 *     summary: Get a contact group
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *   put:
 *     tags: [Contacts]
 *     summary: Update a contact group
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
 *               name: { type: string }
 *               description: { type: string }
 *               order: { type: integer }
 *               active: { type: boolean }
 *   delete:
 *     tags: [Contacts]
 *     summary: Delete a contact group
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 */
router.get('/groups/:id', (req, res) =>
  contactController.getGroupById(req, res)
);
router.put('/groups/:id', requireEditor, enforceTenantIsolation, (req, res) =>
  contactController.updateGroup(req, res)
);
router.delete('/groups/:id', requireEditor, enforceTenantIsolation, (req, res) =>
  contactController.deleteGroup(req, res)
);

// ============================================
// CONTACTS ROUTES
// ============================================

/**
 * @openapi
 * /api/contacts/groups/{groupId}/contacts:
 *   get:
 *     tags: [Contacts]
 *     summary: List contacts in a group
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: groupId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: includeInactive
 *         schema: { type: boolean }
 *   post:
 *     tags: [Contacts]
 *     summary: Create a contact in a group
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: groupId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [firstName, lastName]
 *             properties:
 *               firstName: { type: string, example: Maria }
 *               lastName: { type: string, example: Lopez }
 *               title: { type: string }
 *               company: { type: string }
 *               phone: { type: string }
 *               email: { type: string, format: email }
 *               timezone: { type: string }
 *               avatar: { type: string }
 *               order: { type: integer }
 *               metadata: { type: object }
 *               active: { type: boolean }
 */
router.get('/groups/:groupId/contacts', (req, res) =>
  contactController.getAllContacts(req, res)
);
router.post('/groups/:groupId/contacts', requireEditor, enforceTenantIsolation, (req, res) =>
  contactController.createContact(req, res)
);

/**
 * @openapi
 * /api/contacts/{id}:
 *   get:
 *     tags: [Contacts]
 *     summary: Get a contact
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *   put:
 *     tags: [Contacts]
 *     summary: Update a contact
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
 *               firstName: { type: string }
 *               lastName: { type: string }
 *               title: { type: string }
 *               company: { type: string }
 *               phone: { type: string }
 *               email: { type: string, format: email }
 *               timezone: { type: string }
 *               avatar: { type: string }
 *               order: { type: integer }
 *               metadata: { type: object }
 *               active: { type: boolean }
 *   delete:
 *     tags: [Contacts]
 *     summary: Delete a contact
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 */
router.get('/:id',  (req, res) =>
  contactController.getContactById(req, res)
);
router.put('/:id', requireEditor, enforceTenantIsolation, (req, res) =>
  contactController.updateContact(req, res)
);
router.delete('/:id', requireEditor, enforceTenantIsolation, (req, res) =>
  contactController.deleteContact(req, res)
);

export default router;