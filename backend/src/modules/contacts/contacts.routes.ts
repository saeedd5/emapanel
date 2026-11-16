// backend/src/modules/contacts/contacts.routes.ts
import { Router } from 'express';
import { ContactsController } from './contacts.controller';
import { authenticateJwt } from '../../middlewares/auth.middleware';

const router = Router();
const controller = new ContactsController();

router.get('/', authenticateJwt, controller.list);
router.post('/', authenticateJwt, controller.create);
router.put('/:id', authenticateJwt, controller.update);
router.delete('/:id', authenticateJwt, controller.delete);

export default router;