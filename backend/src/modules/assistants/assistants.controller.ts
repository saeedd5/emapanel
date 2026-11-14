//backend/src/modules/assistants/assistants.controller.ts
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




// 📂 آپلود و ثبت سند در پایگاه دانش
  uploadDocument = async (req: Request, res: Response) => {
    try {
      // پشتیبانی از هر دو فرمت توکن (userId یا id)
      const userId = (req as any).user?.userId || (req as any).user?.id;
      const { id } = req.params;
      const file = req.file;
      const retrievalMode = (req.body.retrievalMode === 'chunked' ? 'chunked' : 'full_document') as any;

      if (!file) {
        return res.status(400).json({ status: 'error', message: 'هیچ فایلی ارسال نشده است.' });
      }

      // ساخت نمونه مستقیم از سرویس بدون وابستگی به this (ضد خطای undefined)
      const service = new AssistantsService();
      const result = await service.uploadAssistantDocument(userId, id, file, retrievalMode);

      return res.status(200).json({
        status: 'success',
        data: result,
        message: 'سند با موفقیت در پایگاه دانش دستیار ثبت شد.'
      });
    } catch (error: any) {
      console.error('❌ [DOCUMENT UPLOAD ERROR]:', error.message);
      return res.status(400).json({ status: 'error', message: error.message });
    }
  };

  // 🗑️ حذف سند پایگاه دانش
  deleteDocument = async (req: Request, res: Response) => {
    try {
      const userId = (req as any).user?.userId || (req as any).user?.id;
      const { id } = req.params;

      const service = new AssistantsService();
      const result = await service.deleteAssistantDocument(userId, id);

      return res.status(200).json({
        status: 'success',
        data: result,
        message: 'فایل با موفقیت حذف شد.'
      });
    } catch (error: any) {
      console.error('❌ [DOCUMENT DELETE ERROR]:', error.message);
      return res.status(400).json({ status: 'error', message: error.message });
    }
  };


}





