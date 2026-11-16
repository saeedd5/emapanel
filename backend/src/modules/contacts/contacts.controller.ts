// backend/src/modules/contacts/contacts.controller.ts
import { Request, Response, NextFunction } from 'express';
import { ContactsService } from './contacts.service';

const contactsService = new ContactsService();

export class ContactsController {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user?.userId;
      if (!userId) return res.status(401).json({ message: 'احراز هویت ناموفق بود.' });

      const query = {
        page: req.query.page ? Number(req.query.page) : 1,
        limit: req.query.limit ? Number(req.query.limit) : 15,
        search: req.query.search as string,
        assistantId: req.query.assistantId as string,
      };

      const result = await contactsService.getContacts(userId, query);
      return res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user?.userId;
      if (!userId) return res.status(401).json({ message: 'احراز هویت ناموفق بود.' });

      const {
        name,
        phoneNumber,
        assistantId,
        address,
        contactType,
        businessType,
        businessName,
        googleMapUrl,
        nationalId,
        fileNumber,
        metadata,
      } = req.body;

      if (!phoneNumber) {
        return res.status(400).json({ message: 'وارد کردن شماره تلفن الزامی است.' });
      }

      const result = await contactsService.createContact(userId, {
        name,
        phoneNumber,
        assistantId,
        address,
        contactType,
        businessType,
        businessName,
        googleMapUrl,
        nationalId,
        fileNumber,
        metadata,
      });
      return res.status(201).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user?.userId;
      const { id } = req.params;
      if (!userId) return res.status(401).json({ message: 'احراز هویت ناموفق بود.' });

      const result = await contactsService.updateContact(userId, id, req.body);
      return res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async delete(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user?.userId;
      const { id } = req.params;
      if (!userId) return res.status(401).json({ message: 'احراز هویت ناموفق بود.' });

      await contactsService.deleteContact(userId, id);
      return res.status(200).json({ success: true, message: 'مخاطب با موفقیت حذف گردید.' });
    } catch (error) {
      next(error);
    }
  }
}