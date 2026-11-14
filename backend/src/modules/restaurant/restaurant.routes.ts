import { Router } from 'express';
import { RestaurantController } from './restaurant.controller';
import { authenticateJwt } from '../../middlewares/auth.middleware';

const router = Router();
const controller = new RestaurantController();

router.use(authenticateJwt);

router.get('/menu/:assistantId', controller.getMenu);
router.post('/menu/:assistantId', controller.saveMenu);
router.patch('/menu/item/:itemId/price', controller.updatePrice);
router.get('/dashboard/:assistantId', controller.getDashboard);

export default router;
