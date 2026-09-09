import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AssistantsService } from './assistants.service';
import { VoiceType, AssistantStatus } from '@prisma/client';

const assistantsService = new AssistantsService();

const createAssistantSchema = z.object({
  name: z.string().min(2, 'نام دستیار باید حداقل ۲ کاراکتر باشد'),
  greeting: z.string().min(5, 'سخن شروع مکالمه باید حداقل ۵ کاراکتر باشد'),
  prompt: z.string().min(10, 'پرامپت اصلی باید حداقل ۱۰ کاراکتر باشد'),
  voiceType: z.nativeEnum(VoiceType),
});

export class AssistantsController {
  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const validated = createAssistantSchema.parse(req.body);
      const userId = req.user!.userId;
      const result = await assistantsService.createRequest(userId, validated);
      return res.status(201).json({ success: true, data: result });
    } catch (error) { next(error); }
  }

  async listSelf(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const result = await assistantsService.getUserAssistants(userId);
      return res.status(200).json({ success: true, data: result });
    } catch (error) { next(error); }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const validated = createAssistantSchema.partial().parse(req.body);
      const userId = req.user!.userId;
      const result = await assistantsService.updateRequest(userId, id, validated);
      return res.status(200).json({ success: true, data: result });
    } catch (error) { next(error); }
  }

  async delete(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const userId = req.user!.userId;
      const result = await assistantsService.deleteRequest(userId, id);
      return res.status(200).json({ success: true, data: result });
    } catch (error) { next(error); }
  }

  async getEmbed(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const userId = req.user!.userId;
      const result = await assistantsService.getEmbedCode(userId, id);
      return res.status(200).json({ success: true, data: result });
    } catch (error) { next(error); }
  }

  async adminList(req: Request, res: Response, next: NextFunction) {
    try {
      const status = req.query.status as AssistantStatus;
      const result = await assistantsService.getAdminRequests(status);
      return res.status(200).json({ success: true, data: result });
    } catch (error) { next(error); }
  }

  async adminApprove(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const result = await assistantsService.approveRequest(id);
      return res.status(200).json({ success: true, message: 'دستیار با موفقیت تایید شد.', data: result });
    } catch (error) { next(error); }
  }

  async adminReject(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const result = await assistantsService.rejectRequest(id);
      return res.status(200).json({ success: true, message: 'درخواست رد شد.', data: result });
    } catch (error) { next(error); }
  }
}
