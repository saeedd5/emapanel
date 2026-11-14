// emapanel/backend/src/modules/restaurant/restaurant.controller.ts
import { Request, Response, NextFunction } from 'express';
import { RestaurantService } from './restaurant.service';

const restaurantService = new RestaurantService();

export class RestaurantController {
  async getMenu(req: Request, res: Response, next: NextFunction) {
    try {
      const { assistantId } = req.params;
      const menu = await restaurantService.getMenu(assistantId);
      return res.status(200).json({ success: true, data: menu });
    } catch (error) {
      next(error);
    }
  }

  async saveMenu(req: Request, res: Response, next: NextFunction) {
    try {
      const { assistantId } = req.params;
      const { items } = req.body;
      const result = await restaurantService.saveMenu(assistantId, items || []);
      return res.status(200).json({ success: true, message: 'منوی رستوران با موفقیت بروزرسانی شد.', data: result });
    } catch (error) {
      next(error);
    }
  }

  async updatePrice(req: Request, res: Response, next: NextFunction) {
    try {
      const { itemId } = req.params;
      const { price } = req.body;
      const updated = await restaurantService.updateItemPrice(itemId, price);
      return res.status(200).json({ success: true, message: 'قیمت با موفقیت تغییر کرد.', data: updated });
    } catch (error) {
      next(error);
    }
  }

  async getDashboard(req: Request, res: Response, next: NextFunction) {
    try {
      const { assistantId } = req.params;
      const data = await restaurantService.getDashboardData(assistantId);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
}
