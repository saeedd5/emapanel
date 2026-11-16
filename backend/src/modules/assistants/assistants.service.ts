// backend/src/modules/assistants/assistants.service.ts
import { prisma } from '../../utils/prisma';
import { AssistantStatus, VoiceType } from '@prisma/client';
import axios from 'axios';
import { ENV } from '../../config/env';
import { getDograhHeaders, fetchDograhWorkflow } from './dograh.utils';
import { DograhCompiler } from './dograh.compiler';
import { execSync } from 'child_process';
import { DograhDocumentService } from './dograh.document.service';
export const DOGRAH_PG_CONTAINER = process.env.DOGRAH_PG_CONTAINER || 'dograh-postgres-1';
export class AssistantsService {
  private compiler = new DograhCompiler();
  private documentService = new DograhDocumentService();

  /**
   * ۱. ایجاد دستیار جدید و هدایت به تایید خودکار در داگراه
   */
  async createRequest(userId: string, data: { name: string; greeting: string; prompt: string; voiceType: VoiceType }) {
    const newAssistant = await prisma.assistant.create({
      data: {
        userId,
        name: data.name,
        greeting: data.greeting,
        prompt: data.prompt,
        voiceType: data.voiceType,
        status: AssistantStatus.PENDING,
      },
    });

    try {
      console.log(`⚡ [AUTO APPROVE] دستیار ${newAssistant.name} ثبت و برای ساخت به داگراه ارسال شد.`);
      return await this.approveRequest(newAssistant.id);
    } catch (err: any) {
      console.error('⚠️ خطا در تایید و ساخت خودکار دستیار در داگراه:', err.message);
      return newAssistant;
    }
  }

  /**
   * ۲. دریافت لیست دستیارهای کاربر (همراه با سینک پرامپت و فایل از داگراه)
   */
  async getUserAssistants(userId: string) {
    const assistants = await prisma.assistant.findMany({
      where: { userId },
      include: { addons: true, plugins: true },
      orderBy: { createdAt: 'desc' },
    });

    for (const ast of assistants) {
      if (ast.dograhAgentId && ast.status === AssistantStatus.APPROVED) {
        try {
          const liveWorkflow = await fetchDograhWorkflow(ast.dograhAgentId);
          
          // سینک پرامپت گلوبال
    // سینک پرامپت گلوبال (با تکنیک ماسک کردن پرامپت سیستمی)
          const globalNode = liveWorkflow?.workflow_definition?.nodes?.find(
            (n: any) => n.type === 'globalNode' || n.id === '2'
          );
          
          if (globalNode && typeof globalNode.data?.prompt === 'string') {
            const SYSTEM_SEPARATOR = "### --- EMA_SYSTEM_PROMPT --- ###";
            const livePromptFull = globalNode.data.prompt;
            
            // 🌟 متن را از جداکننده قیچی می‌کنیم و فقط بخش بالایی (پرامپت کاربر) را برمی‌داریم
            const cleanUserPrompt = livePromptFull.split(SYSTEM_SEPARATOR)[0].trim();
            const currentDbPrompt = (ast.prompt || '').trim();

            // اگر کاربر در داگراه پرامپت خودش را ادیت کرده بود، فقط همان را سینک کن
            if (cleanUserPrompt && cleanUserPrompt !== currentDbPrompt) {
              await prisma.assistant.update({
                where: { id: ast.id },
                data: { prompt: cleanUserPrompt }
              });
            }
            
            // 🌟 همیشه به فرانت‌اند فقط پرامپت تمیز کاربر را برگردان
            ast.prompt = cleanUserPrompt;
          }

          // سینک فایل پایگاه دانش
          const startNode = liveWorkflow?.workflow_definition?.nodes?.find(
            (n: any) => n.type === 'startCall' || n.id === '1'
          );
          const liveDocUuid = startNode?.data?.document_uuids?.[0] || null;

          if (liveDocUuid !== ast.documentUuid) {
            if (!liveDocUuid) {
              await prisma.assistant.update({
                where: { id: ast.id },
                data: { documentUuid: null, documentName: null, documentSize: null }
              });
              ast.documentUuid = null;
              ast.documentName = null;
            } else {
              try {
                const docInfoSql = `SELECT filename, file_size_bytes, retrieval_mode FROM knowledge_base_documents WHERE document_uuid = '${liveDocUuid}' LIMIT 1;`;
                const docRaw = execSync(`docker exec -i ${DOGRAH_PG_CONTAINER} psql -U postgres -d postgres -t -A -F"|"`, { input: docInfoSql, encoding: 'utf-8' }).trim();                if (docRaw) {
                  const [dName, dSize, dMode] = docRaw.split('|');
                  await prisma.assistant.update({
                    where: { id: ast.id },
                    data: {
                      documentUuid: liveDocUuid,
                      documentName: dName,
                      documentSize: parseInt(dSize || '0'),
                      documentMode: dMode
                    }
                  });
                  ast.documentUuid = liveDocUuid;
                  ast.documentName = dName;
                }
              } catch (e) {}
            }
          }
        } catch (e) {}
      }
    }
    return assistants;
  }

  /**
   * 📤 آپلود فایل و ثبت در پایگاه دانش داگراه
   */
  async uploadAssistantDocument(
    userId: string,
    assistantId: string,
    file: Express.Multer.File,
    retrievalMode: 'full_document' | 'chunked'
  ) {
    const assistant = await prisma.assistant.findFirst({
      where: { id: assistantId, userId },
    });

    if (!assistant) throw new Error('دستیار یافت نشد.');

    if (assistant.documentUuid) {
      this.documentService.deleteDocumentFromDograh(assistant.documentUuid);
    }

    const documentUuid = await this.documentService.registerDocumentInDograh({
      filename: file.originalname,
      buffer: file.buffer,
      mimeType: file.mimetype || 'text/plain',
      sizeBytes: file.size,
      retrievalMode,
    });

    const updated = await prisma.assistant.update({
      where: { id: assistantId },
      data: {
        documentUuid,
        documentName: file.originalname,
        documentSize: file.size,
        documentMode: retrievalMode,
        documentMimeType: file.mimetype || 'text/plain',
      },
    });

    await this.compileAndPublishWorkflow(assistantId);
    return updated;
  }

  /**
   * 🗑️ حذف فایل از پایگاه دانش
   */
  async deleteAssistantDocument(userId: string, assistantId: string) {
    const assistant = await prisma.assistant.findFirst({
      where: { id: assistantId, userId },
    });

    if (!assistant) throw new Error('دستیار یافت نشد.');

    if (assistant.documentUuid) {
      this.documentService.deleteDocumentFromDograh(assistant.documentUuid);
    }

    const updated = await prisma.assistant.update({
      where: { id: assistantId },
      data: {
        documentUuid: null,
        documentName: null,
        documentSize: null,
        documentMode: 'full_document',
        documentMimeType: null,
      },
    });

    await this.compileAndPublishWorkflow(assistantId);
    return updated;
  }

  /**
   * ۳. ویرایش دستیار توسط کاربر از پنل
   */
  async updateRequest(userId: string, id: string, data: { name?: string; greeting?: string; prompt?: string; voiceType?: VoiceType }) {
    const request = await prisma.assistant.findUnique({ where: { id } });
    if (!request || request.userId !== userId) {
      throw new Error('دستیار یافت نشد یا دسترسی مجاز نیست.');
    }

    await prisma.assistant.update({
      where: { id },
      data: {
        ...data,
        status: AssistantStatus.APPROVED,
      },
    });

    try {
      return await this.approveRequest(id);
    } catch (err: any) {
      console.error('⚠️ خطا در همگام‌سازی ویرایش دستیار در داگراه:', err.message);
      return prisma.assistant.findUnique({ where: { id } });
    }
  }

  /**
   * ۴. حذف دستیار
   */
/**
   * ۴. حذف دستیار (همراه با آرشیو ورک‌فلو، ابطال embed-token و حذف سند پایگاه دانش در داگراه)
   */
  async deleteRequest(userId: string, id: string) {
    const request = await prisma.assistant.findUnique({ where: { id } });
    if (!request || request.userId !== userId) {
      throw new Error('دستیار یافت نشد یا دسترسی مجاز نیست.');
    }

    const hasDograhConfig =
      Boolean(ENV.DOGRAH_API_KEY) &&
      ENV.DOGRAH_API_KEY !== 'your-dograh-secret-api-key-here' &&
      Boolean(ENV.DOGRAH_API_URL);

    // ۱. حذف سند پایگاه دانش از داگراه (در صورت وجود)
    if (request.documentUuid) {
      try {
        if (hasDograhConfig) {
          await axios
            .delete(`${ENV.DOGRAH_API_URL}/api/v1/knowledge-base/documents/${request.documentUuid}`, getDograhHeaders())
            .catch(() => {});
        }
        this.documentService.deleteDocumentFromDograh(request.documentUuid);
      } catch (err: any) {
        console.warn('⚠️ [DOGRAH DOC DELETE WARN]:', err.message);
      }
    }

    // ۲. آرشیو کردن ورک‌فلو و حذف توکن ویجت در داگراه (در صورت اتصال)
    if (request.dograhAgentId && hasDograhConfig) {
      try {
        await axios.put(
          `${ENV.DOGRAH_API_URL}/api/v1/workflow/${request.dograhAgentId}/status`,
          { status: 'archived' },
          getDograhHeaders()
        );
        await axios
          .delete(`${ENV.DOGRAH_API_URL}/api/v1/workflow/${request.dograhAgentId}/embed-token`, getDograhHeaders())
          .catch(() => {});
        console.log(`🗄️ [DOGRAH ARCHIVED] دستیار ${request.dograhAgentId} در داگراه آرشیو شد.`);
      } catch (err: any) {
        console.warn('⚠️ [DOGRAH ARCHIVE WARN]:', err.response?.data || err.message);
      }
    }

    // ۳. حذف دستیار و داده‌های وابسته از دیتابیس پنل
    await prisma.assistant.delete({ where: { id } });
    return { message: 'دستیار با موفقیت حذف شد.' };
  }

  async getAdminRequests(status?: AssistantStatus) {
    return prisma.assistant.findMany({
      where: status ? { status } : {},
      include: {
        user: { select: { phoneNumber: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * ۶. تایید و ایجاد قطعی در داگراه (کاملاً تمیز، استاندارد و بدون عدد ۱۳)
   */
  async approveRequest(id: string) {
    const request = await prisma.assistant.findUnique({
      where: { id },
      include: { user: true, addons: true, plugins: true },
    });

    if (!request) throw new Error('درخواست یافت نشد.');

    let dograhAgentId = request.dograhAgentId;

    if (ENV.DOGRAH_API_KEY && ENV.DOGRAH_API_KEY !== 'your-dograh-secret-api-key-here') {
      try {
        if (!dograhAgentId) {
          const basicPayload = {
            name: `${request.name} - ${request.user.phoneNumber}`,
            workflow_definition: {
              nodes: [
                {
                  id: "1",
                  type: "startCall",
                  position: { x: 175, y: 60 },
                  data: {
                    prompt: "",
                    name: "start call",
                    allow_interrupt: true,
                    add_global_prompt: true,
                    delayed_start: false,
                    is_start: true,
                    extraction_enabled: false,
                    greeting_type: "text",
                    greeting: request.greeting,
                    delayed_start_duration: 2,
                    pre_call_fetch_mode: "always",
                    pre_call_fetch_url: `https://panel.emait.ir/api/v1/integrations/contacts/lookup/${id}`,
                    invalid: false,
                    validationMessage: null,
                    tool_uuids: []
                  },
                  measured: { width: 400, height: 219 },
                  selected: false
                },
                {
                  id: "2",
                  type: "globalNode",
                  position: { x: -360, y: -380 },
                  data: {
                    name: "Global Node",
                    prompt: request.prompt,
                    allow_interrupt: false,
                    tool_uuids: []
                  },
                  measured: { width: 400, height: 219 },
                  selected: false
                }
              ],
              edges: [],
              viewport: { x: 245.75, y: 344, zoom: 0.75 }
            }
          };

          const createRes = await axios.post(
            `${ENV.DOGRAH_API_URL}/api/v1/workflow/create/definition`,
            basicPayload,
            getDograhHeaders()
          );

          if (createRes.data?.id || createRes.data?.workflow_id) {
            dograhAgentId = String(createRes.data?.id || createRes.data?.workflow_id);
            console.log(`🆕 [DOGRAH CREATED]: دستیار جدید با شناسه واقعی ${dograhAgentId} ثبت گردید.`);
          }
        }

        await prisma.assistant.update({
          where: { id },
          data: { dograhAgentId },
        });

        // 🚀 کامپایل ابزارها و انتشار ورک‌فلو با تنظیمات جدید
        await this.compiler.compileAndPublishWorkflow(id);

      } catch (err: any) {
        console.warn('⚠️ [DOGRAH SYNC ERROR]:', err.response?.data || err.message);
      }
    }

    return prisma.assistant.update({
      where: { id },
      data: {
        status: AssistantStatus.APPROVED,
        dograhAgentId: dograhAgentId, // 🌟 دیگر هیچ خبری از '13' نیست!
      },
    });
  }

  async rejectRequest(id: string) {
    const request = await prisma.assistant.findUnique({ where: { id } });
    if (!request) throw new Error('درخواست یافت نشد.');

    return prisma.assistant.update({
      where: { id },
      data: { status: AssistantStatus.REJECTED },
    });
  }

  async compileAndPublishWorkflow(assistantId: string): Promise<void> {
    return this.compiler.compileAndPublishWorkflow(assistantId);
  }

  async getEmbedCode(userId: string, id: string) {
    const assistant = await prisma.assistant.findFirst({
      where: { id, userId },
    });

    if (!assistant) throw new Error('دستیار یافت نشد.');
    if (assistant.status !== AssistantStatus.APPROVED || !assistant.dograhAgentId) {
      throw new Error('دستیار هنوز تایید نشده است یا فعال نیست.');
    }

    const dograhId = assistant.dograhAgentId;
    const dograhApiUrl = ENV.DOGRAH_API_URL.replace(/\/$/, '');
    let token = '';

    if (ENV.DOGRAH_API_KEY && ENV.DOGRAH_API_KEY !== 'your-dograh-secret-api-key-here') {
      try {
        const res = await axios.post(
          `${dograhApiUrl}/api/v1/workflow/${dograhId}/embed-token`,
          { allowed_domains: null, expires_in_days: 365, settings: {} },
          getDograhHeaders()
        );
        if (res.data?.token) {
          token = res.data.token;
        }
      } catch (err: any) {}
    }

    const scriptSnippet = `<!-- EmaPanel Voice Assistant Widget -->
<script>
  (function(d, s, id) {
    var js, fjs = d.getElementsByTagName(s)[0];
    if (d.getElementById(id)) return;
    js = d.createElement(s); js.id = id;
    js.src = 'https://panel.emait.ir/widget.js?token=${token}&environment=production&apiEndpoint=${dograhApiUrl}';
    js.setAttribute('data-dograh-context', JSON.stringify({
      page_url: window.location.href,
      today: new Date().toLocaleDateString('fa-IR-u-nu-latn')
    }));
    js.async = true;
    fjs.parentNode.insertBefore(js, fjs);
  }(document, 'script', 'ema-widget'));
</script>`;

    return {
      dograhAgentId: dograhId,
      scriptSnippet,
      iframeSnippet: `<iframe src="${dograhApiUrl}/agent/${dograhId}" allow="microphone" width="100%" height="600" style="border:none;border-radius:16px;"></iframe>`,
      directUrl: `${dograhApiUrl}/agent/${dograhId}`,
    };
  }
}


























// // //backend/src/modules/assistants/assistants.service.ts

// import { prisma } from '../../utils/prisma';
// import { AssistantStatus, VoiceType } from '@prisma/client';
// import axios from 'axios';
// import { ENV } from '../../config/env';
// import { getDograhHeaders, fetchDograhWorkflow } from './dograh.utils';
// import { DograhCompiler } from './dograh.compiler';
// import { execSync } from 'child_process';
// import { DograhDocumentService } from './dograh.document.service';
// export class AssistantsService {
//   private compiler = new DograhCompiler();

//   /**
//    * ۱. ایجاد دستیار جدید
//    */
//   async createRequest(userId: string, data: { name: string; greeting: string; prompt: string; voiceType: VoiceType }) {
//     const newAssistant = await prisma.assistant.create({
//       data: {
//         userId,
//         name: data.name,
//         greeting: data.greeting,
//         prompt: data.prompt,
//         voiceType: data.voiceType,
//         status: AssistantStatus.PENDING,
//       },
//     });

//     try {
//       console.log(`⚡ [AUTO APPROVE] دستیار ${newAssistant.name} ثبت و به سوی ساخت در داگراه هدایت شد.`);
//       return await this.approveRequest(newAssistant.id);
//     } catch (err: any) {
//       console.error('⚠️ خطا در تایید و ساخت خودکار دستیار در داگراه:', err.message);
//       return newAssistant;
//     }
//   }

//   /**
//    * ۲. دریافت لیست دستیارهای کاربر (همراه با سینک معکوس زنده از داگراه)
//    * اگر شما در داگراه نود globalNode را ادیت کرده باشید، این تابع آن را به دیتابیس پنل منتقل می‌کند.
//    */
//   async getUserAssistants(userId: string) {
//     const assistants = await prisma.assistant.findMany({
//       where: { userId },
//       include: { addons: true, plugins: true },
//       orderBy: { createdAt: 'desc' },
//     });

//     // 🔄 همگام‌سازی دوسویه پرامپت و فایل: داگراه ⬅️ پنل کاربری
//     for (const ast of assistants) {
//       if (ast.dograhAgentId && ast.status === AssistantStatus.APPROVED) {
//         try {
//           const liveWorkflow = await fetchDograhWorkflow(ast.dograhAgentId);
          
//           // ۱. سینک پرامپت گلوبال
//           const globalNode = liveWorkflow?.workflow_definition?.nodes?.find(
//             (n: any) => n.type === 'globalNode' || n.id === '2'
//           );
//           if (globalNode && globalNode.data?.prompt && globalNode.data.prompt !== ast.prompt) {
//             await prisma.assistant.update({
//               where: { id: ast.id },
//               data: { prompt: globalNode.data.prompt }
//             });
//             ast.prompt = globalNode.data.prompt;
//           }

//           // ۲. 📂 سینک فایل نود startCall (اگر در داگراه سند را تغییر داده یا پاک کرده باشید)
//           const startNode = liveWorkflow?.workflow_definition?.nodes?.find(
//             (n: any) => n.type === 'startCall' || n.id === '1'
//           );
//           const liveDocUuid = startNode?.data?.document_uuids?.[0] || null;

//           if (liveDocUuid !== ast.documentUuid) {
//             if (!liveDocUuid) {
//               // سند در داگراه پاک شده
//               await prisma.assistant.update({
//                 where: { id: ast.id },
//                 data: { documentUuid: null, documentName: null, documentSize: null }
//               });
//               ast.documentUuid = null;
//               ast.documentName = null;
//             } else {
//               // سند جدید در داگراه ثبت شده: مشخصاتش را بخوان و سینک کن
//               try {
//                 const docInfoSql = `SELECT filename, file_size_bytes, retrieval_mode FROM knowledge_base_documents WHERE document_uuid = '${liveDocUuid}' LIMIT 1;`;
//                 const docRaw = execSync(`docker exec -i dograh_postgres_1 psql -U postgres -d postgres -t -A -F"|"`, { input: docInfoSql, encoding: 'utf-8' }).trim();
//                 if (docRaw) {
//                   const [dName, dSize, dMode] = docRaw.split('|');
//                   await prisma.assistant.update({
//                     where: { id: ast.id },
//                     data: {
//                       documentUuid: liveDocUuid,
//                       documentName: dName,
//                       documentSize: parseInt(dSize || '0'),
//                       documentMode: dMode
//                     }
//                   });
//                   ast.documentUuid = liveDocUuid;
//                   ast.documentName = dName;
//                 }
//               } catch (e) {}
//             }
//           }

//         } catch (e) {}
//       }
//     }

//     return assistants;
//   }
  














//   private documentService = new DograhDocumentService();

//   /**
//    * 📤 آپلود فایل، ثبت در پایگاه دانش داگراه و انتشار مجدد
//    */
//   async uploadAssistantDocument(
//     userId: string,
//     assistantId: string,
//     file: Express.Multer.File,
//     retrievalMode: 'full_document' | 'chunked'
//   ) {
//     const assistant = await prisma.assistant.findFirst({
//       where: { id: assistantId, userId },
//     });

//     if (!assistant) throw new Error('دستیار یافت نشد.');

//     // اگر قبلاً سندی داشته، ابتدا سند قبلی را از داگراه پاک کن
//     if (assistant.documentUuid) {
//       this.documentService.deleteDocumentFromDograh(assistant.documentUuid);
//     }

//     // ثبت سند در داگراه
//     const documentUuid = await this.documentService.registerDocumentInDograh({
//       filename: file.originalname,
//       buffer: file.buffer,
//       mimeType: file.mimetype || 'text/plain',
//       sizeBytes: file.size,
//       retrievalMode,
//     });

//     // ذخیره در دیتابیس پنل
//     const updated = await prisma.assistant.update({
//       where: { id: assistantId },
//       data: {
//         documentUuid,
//         documentName: file.originalname,
//         documentSize: file.size,
//         documentMode: retrievalMode,
//         documentMimeType: file.mimetype || 'text/plain',
//       },
//     });

//     // کامپایل مجدد ورک‌فلو جهت اتصال شناسه فایل به نود startCall
//     await this.compileAndPublishWorkflow(assistantId);

//     return updated;
//   }

//   /**
//    * 🗑️ حذف فایل از دستیار و داگراه
//    */
//   async deleteAssistantDocument(userId: string, assistantId: string) {
//     const assistant = await prisma.assistant.findFirst({
//       where: { id: assistantId, userId },
//     });

//     if (!assistant) throw new Error('دستیار یافت نشد.');

//     if (assistant.documentUuid) {
//       this.documentService.deleteDocumentFromDograh(assistant.documentUuid);
//     }

//     const updated = await prisma.assistant.update({
//       where: { id: assistantId },
//       data: {
//         documentUuid: null,
//         documentName: null,
//         documentSize: null,
//         documentMode: 'full_document',
//         documentMimeType: null,
//       },
//     });

//     await this.compileAndPublishWorkflow(assistantId);

//     return updated;
//   }







//   /**
//    * ۳. ویرایش دستیار توسط کاربر از پنل
//    */
//   async updateRequest(userId: string, id: string, data: { name?: string; greeting?: string; prompt?: string; voiceType?: VoiceType }) {
//     const request = await prisma.assistant.findUnique({ where: { id } });

//     if (!request || request.userId !== userId) {
//       throw new Error('دستیار یافت نشد یا دسترسی مجاز نیست.');
//     }

//     await prisma.assistant.update({
//       where: { id },
//       data: {
//         ...data,
//         status: AssistantStatus.APPROVED,
//       },
//     });

//     try {
//       return await this.approveRequest(id);
//     } catch (err: any) {
//       console.error('⚠️ خطا در همگام‌سازی ویرایش دستیار در داگراه:', err.message);
//       return prisma.assistant.findUnique({ where: { id } });
//     }
//   }

//   /**
//    * ۴. حذف دستیار
//    */
//   async deleteRequest(userId: string, id: string) {
//     const request = await prisma.assistant.findUnique({ where: { id } });

//     if (!request || request.userId !== userId) {
//       throw new Error('دستیار یافت نشد یا دسترسی مجاز نیست.');
//     }

//     await prisma.assistant.delete({ where: { id } });
//     return { message: 'دستیار با موفقیت حذف شد.' };
//   }

//   /**
//    * ۵. دریافت درخواست‌ها برای ادمین
//    */
//   async getAdminRequests(status?: AssistantStatus) {
//     return prisma.assistant.findMany({
//       where: status ? { status } : {},
//       include: {
//         user: {
//           select: { phoneNumber: true },
//         },
//       },
//       orderBy: { createdAt: 'desc' },
//     });
//   }

//   /**
//    * ۶. تایید و ایجاد دستیار در داگراه
//    */
//   async approveRequest(id: string) {
//     const request = await prisma.assistant.findUnique({
//       where: { id },
//       include: { user: true, addons: true, plugins: true },
//     });

//     if (!request) throw new Error('درخواست یافت نشد.');

//     let dograhAgentId = request.dograhAgentId;

//     if (ENV.DOGRAH_API_KEY && ENV.DOGRAH_API_KEY !== 'your-dograh-secret-api-key-here') {
//       try {
//         // اگر دستیار هنوز شناسه داگراه ندارد، یک استخوان‌بندی اولیه در داگراه بساز
//         if (!dograhAgentId) {
//           const basicPayload = {
//             name: `${request.name} - ${request.user.phoneNumber}`,
//             workflow_definition: {
//               nodes: [
//                 {
//                   id: "1",
//                   type: "startCall",
//                   position: { x: 175, y: 60 },
//                   data: {
//                     prompt: "",
//                     name: "start call",
//                     allow_interrupt: true,
//                     add_global_prompt: true,
//                     delayed_start: false,
//                     is_start: true,
//                     extraction_enabled: false,
//                     greeting_type: "text",
//                     greeting: request.greeting,
//                     delayed_start_duration: 2,
//                     pre_call_fetch_mode: "always",
//                     pre_call_fetch_url: `https://panel.emait.ir/api/v1/integrations/contacts/lookup/${dograhAgentId || '13'}`,
//                     invalid: false,
//                     validationMessage: null,
//                     tool_uuids: []
//                   },
//                   measured: { width: 400, height: 219 },
//                   selected: false
//                 },
//                 {
//                   id: "2",
//                   type: "globalNode",
//                   position: { x: -360, y: -380 },
//                   data: {
//                     name: "Global Node",
//                     prompt: request.prompt,
//                     allow_interrupt: false,
//                     tool_uuids: []
//                   },
//                   measured: { width: 400, height: 219 },
//                   selected: false
//                 }
//               ],
//               edges: [],
//               viewport: { x: 245.75, y: 344, zoom: 0.75 }
//             }
//           };

//           const createRes = await axios.post(
//             `${ENV.DOGRAH_API_URL}/api/v1/workflow/create/definition`,
//             basicPayload,
//             getDograhHeaders()
//           );

//           if (createRes.data?.id || createRes.data?.workflow_id) {
//             dograhAgentId = String(createRes.data?.id || createRes.data?.workflow_id);
//             console.log(`🆕 [DOGRAH CREATED]: دستیار جدید با شناسه ${dograhAgentId} ثبت گردید.`);
//           }
//         }

//         await prisma.assistant.update({
//           where: { id },
//           data: { dograhAgentId },
//         });

//         // فراخوانی کامپایلر هوشمند برای تزریق ابزارها و انتشار
//         await this.compiler.compileAndPublishWorkflow(id);

//       } catch (err: any) {
//         console.warn('⚠️ [DOGRAH SYNC ERROR]:', err.response?.data || err.message);
//       }
//     }

//     return prisma.assistant.update({
//       where: { id },
//       data: {
//         status: AssistantStatus.APPROVED,
//         dograhAgentId: dograhAgentId || '13',
//       },
//     });
//   }

//   /**
//    * ۷. رد درخواست
//    */
//   async rejectRequest(id: string) {
//     const request = await prisma.assistant.findUnique({ where: { id } });
//     if (!request) throw new Error('درخواست یافت نشد.');

//     return prisma.assistant.update({
//       where: { id },
//       data: { status: AssistantStatus.REJECTED },
//     });
//   }

//   /**
//    * ۸. متد عمومی کامپایلر (جهت سازگاری کامل با integrations.service.ts)
//    */
//   async compileAndPublishWorkflow(assistantId: string): Promise<void> {
//     return this.compiler.compileAndPublishWorkflow(assistantId);
//   }

//   /**
//    * ۹. ساخت کد امبد ویجت صوتی
//    */
//   async getEmbedCode(userId: string, id: string) {
//     const assistant = await prisma.assistant.findFirst({
//       where: { id, userId },
//     });

//     if (!assistant) throw new Error('دستیار یافت نشد.');
//     if (assistant.status !== AssistantStatus.APPROVED || !assistant.dograhAgentId) {
//       throw new Error('دستیار هنوز تایید نشده است یا فعال نیست.');
//     }

//     const dograhId = assistant.dograhAgentId;
//     const dograhApiUrl = ENV.DOGRAH_API_URL.replace(/\/$/, '');
//     let token = '';

//     if (ENV.DOGRAH_API_KEY && ENV.DOGRAH_API_KEY !== 'your-dograh-secret-api-key-here') {
//       try {
//         const res = await axios.post(
//           `${dograhApiUrl}/api/v1/workflow/${dograhId}/embed-token`,
//           { allowed_domains: null, expires_in_days: 365, settings: {} },
//           getDograhHeaders()
//         );
//         if (res.data?.token) {
//           token = res.data.token;
//         }
//       } catch (err: any) {}
//     }

//     const scriptSnippet = `<!-- EmaPanel Voice Assistant Widget -->
// <script>
//   (function(d, s, id) {
//     var js, fjs = d.getElementsByTagName(s)[0];
//     if (d.getElementById(id)) return;
//     js = d.createElement(s); js.id = id;
//     js.src = 'https://panel.emait.ir/widget.js?token=${token}&environment=production&apiEndpoint=${dograhApiUrl}';
//     js.setAttribute('data-dograh-context', JSON.stringify({
//       page_url: window.location.href,
//       today: new Date().toLocaleDateString('fa-IR-u-nu-latn')
//     }));
//     js.async = true;
//     fjs.parentNode.insertBefore(js, fjs);
//   }(document, 'script', 'ema-widget'));
// </script>`;

//     return {
//       dograhAgentId: dograhId,
//       scriptSnippet,
//       iframeSnippet: `<iframe src="${dograhApiUrl}/agent/${dograhId}" allow="microphone" width="100%" height="600" style="border:none;border-radius:16px;"></iframe>`,
//       directUrl: `${dograhApiUrl}/agent/${dograhId}`,
//     };
//   }
// }

























































// import { prisma } from '../../utils/prisma';
// import { AssistantStatus, VoiceType } from '@prisma/client';
// import axios from 'axios';
// import crypto from 'crypto';
// import { execSync } from 'child_process';
// import { ENV } from '../../config/env';

// function runDograhQuery(sql: string) {
//   try {
//     execSync(
//       `docker exec -i dograh-postgres-1 psql -U postgres -d postgres`,
//       { input: sql, encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'] }
//     );
//     console.log(`🗄️ [DOGRAH DB SUCCESS]: ابزار با موفقیت در جدول tools دگراه ثبت شد.`);
//   } catch (err: any) {
//     console.error('⚠️ [DOGRAH DB ERROR]:', err.stderr || err.message);
//   }
// }

// function generateDeterministicUUID(input: string): string {
//   const hash = crypto.createHash('sha1').update(input).digest('hex');
//   return [
//     hash.substring(0, 8),
//     hash.substring(8, 12),
//     `4${hash.substring(13, 16)}`,
//     `a${hash.substring(17, 20)}`,
//     hash.substring(20, 32)
//   ].join('-');
// }

// export class AssistantsService {
//   async createRequest(userId: string, data: { name: string; greeting: string; prompt: string; voiceType: VoiceType }) {
//     const newAssistant = await prisma.assistant.create({
//       data: {
//         userId,
//         name: data.name,
//         greeting: data.greeting,
//         prompt: data.prompt,
//         voiceType: data.voiceType,
//         status: AssistantStatus.PENDING,
//       },
//     });

//     try {
//       console.log(`⚡ [AUTO APPROVE] دستیار ${newAssistant.name} ثبت و در دگراه ساخته شد.`);
//       return await this.approveRequest(newAssistant.id);
//     } catch (err: any) {
//       console.error('⚠️ خطا در ساخت خودکار دستیار در دگراه:', err.message);
//       return newAssistant;
//     }
//   }

//   async getUserAssistants(userId: string) {
//     return prisma.assistant.findMany({
//       where: { userId },
//       include: { addons: true, plugins: true },
//       orderBy: { createdAt: 'desc' },
//     });
//   }

//   async updateRequest(userId: string, id: string, data: { name?: string; greeting?: string; prompt?: string; voiceType?: VoiceType }) {
//     const request = await prisma.assistant.findUnique({ where: { id } });

//     if (!request || request.userId !== userId) {
//       throw new Error('دستیار یافت نشد یا دسترسی مجاز نیست.');
//     }

//     await prisma.assistant.update({
//       where: { id },
//       data: {
//         ...data,
//         status: AssistantStatus.APPROVED,
//       },
//     });

//     try {
//       return await this.approveRequest(id);
//     } catch (err: any) {
//       console.error('⚠️ خطا در همگام‌سازی ویرایش دستیار در دگراه:', err.message);
//       return prisma.assistant.findUnique({ where: { id } });
//     }
//   }

//   async deleteRequest(userId: string, id: string) {
//     const request = await prisma.assistant.findUnique({ where: { id } });

//     if (!request || request.userId !== userId) {
//       throw new Error('دستیار یافت نشد یا دسترسی مجاز نیست.');
//     }

//     await prisma.assistant.delete({ where: { id } });
//     return { message: 'دستیار با موفقیت حذف شد.' };
//   }

//   async getAdminRequests(status?: AssistantStatus) {
//     return prisma.assistant.findMany({
//       where: status ? { status } : {},
//       include: {
//         user: {
//           select: { phoneNumber: true },
//         },
//       },
//       orderBy: { createdAt: 'desc' },
//     });
//   }

//   async approveRequest(id: string) {
//     const request = await prisma.assistant.findUnique({
//       where: { id },
//       include: { user: true, addons: true, plugins: true },
//     });

//     if (!request) throw new Error('درخواست یافت نشد.');

//     let dograhAgentId = request.dograhAgentId;

//     if (ENV.DOGRAH_API_KEY && ENV.DOGRAH_API_KEY !== 'your-dograh-secret-api-key-here') {
//       const headers = {
//         headers: {
//           'X-API-Key': ENV.DOGRAH_API_KEY,
//           'Content-Type': 'application/json',
//         }
//       };

//       try {
//         if (!dograhAgentId) {
//           const basicPayload = {
//             name: `${request.name} - ${request.user.phoneNumber}`,
//             workflow_definition: {
//               nodes: [
//                 {
//                   id: "1",
//                   type: "startCall",
//                   position: { x: 175, y: 60 },
//                   data: {
//                     prompt: request.prompt,
//                     name: "start call",
//                     allow_interrupt: true,
//                     add_global_prompt: false,
//                     delayed_start: false,
//                     is_start: true,
//                     extraction_enabled: false,
//                     greeting_type: "text",
//                     greeting: request.greeting,
//                     delayed_start_duration: 2,
//                     pre_call_fetch_mode: "always",
//                     pre_call_fetch_url: `https://panel.emait.ir/api/v1/integrations/contacts/lookup/${dograhAgentId || '13'}`,
//                     invalid: false,
//                     validationMessage: null,
//                     tool_uuids: []
//                   },
//                   measured: { width: 400, height: 219 },
//                   selected: false
//                 },
//                 {
//                   id: "2",
//                   type: "globalNode",
//                   position: { x: -360, y: -380 },
//                   data: {
//                     name: "Global Node",
//                     prompt: "هویت و لحن کلی دستیار هوشمند صوتی.",
//                     allow_interrupt: false,
//                     tool_uuids: []
//                   },
//                   measured: { width: 400, height: 219 },
//                   selected: false
//                 }
//               ],
//               edges: [],
//               viewport: { x: 245.75, y: 344, zoom: 0.75 }
//             }
//           };

//           const createRes = await axios.post(
//             `${ENV.DOGRAH_API_URL}/api/v1/workflow/create/definition`,
//             basicPayload,
//             headers
//           );

//           if (createRes.data?.id || createRes.data?.workflow_id) {
//             dograhAgentId = String(createRes.data?.id || createRes.data?.workflow_id);
//             console.log(`🆕 [DOGRAH CREATED] دستیار پایه جدید با شناسه ${dograhAgentId} ثبت شد.`);
//           }
//         } 

//         await prisma.assistant.update({
//           where: { id },
//           data: { dograhAgentId },
//         });

//         await this.compileAndPublishWorkflow(id);

//       } catch (err: any) {
//         console.warn('⚠️ [DOGRAH SYNC ERROR]:', err.response?.data || err.message);
//       }
//     }

//     return prisma.assistant.update({
//       where: { id },
//       data: {
//         status: AssistantStatus.APPROVED,
//         dograhAgentId: dograhAgentId || '13',
//       },
//     });
//   }

//   async rejectRequest(id: string) {
//     const request = await prisma.assistant.findUnique({ where: { id } });
//     if (!request) throw new Error('درخواست یافت نشد.');

//     return prisma.assistant.update({
//       where: { id },
//       data: { status: AssistantStatus.REJECTED },
//     });
//   }

//   async compileAndPublishWorkflow(assistantId: string) {
//     const assistant = await prisma.assistant.findUnique({
//       where: { id: assistantId },
//       include: { user: true, addons: true, plugins: true },
//     });

//     if (!assistant || !assistant.dograhAgentId) {
//       throw new Error('دستیار یافت نشد یا شناسه دگراه ندارد.');
//     }

//     const dograhAgentId = assistant.dograhAgentId;
//     const headers = {
//       headers: {
//         'X-API-Key': ENV.DOGRAH_API_KEY,
//         'Content-Type': 'application/json',
//       }
//     };

//     let compiledPrompt = assistant.prompt;

//     compiledPrompt += `\n\n- زمان این تماس: هم‌اکنون ساعت {{current_time_text}} (روز {{today_date_text}}) است. اگر مشتری درباره زمان یا تاریخ پرسید بر همین اساس پاسخ بده.`;

//     const workflowPayload = {
//       name: `${assistant.name} - ${assistant.user.phoneNumber}`,
//       workflow_definition: {
//         nodes: [
//           {
//             id: "1",
//             type: "startCall",
//             position: { x: 175, y: 60 },
//             data: {
//               prompt: "",
//               name: "start call",
//               allow_interrupt: true,
//               add_global_prompt: false,
//               delayed_start: false,
//               is_start: true,
//               extraction_enabled: false,
//               greeting_type: "text",
//               greeting: assistant.greeting,
//               delayed_start_duration: 2,
//               pre_call_fetch_mode: "always",
//               pre_call_fetch_url: `https://panel.emait.ir/api/v1/integrations/contacts/lookup/${dograhAgentId}`,
//               invalid: false,
//               validationMessage: null,
//               tool_uuids: [] as string[]
//             },
//             measured: { width: 400, height: 219 },
//             selected: true
//           },
//           {
//             id: "2",
//             type: "globalNode",
//             position: { x: -360, y: -380 },
//             data: {
//               name: "Global Node",
//               prompt: "شما یک دستیار هوشمند صوتی پاسخگو و محترم به زبان فارسی هستید.",
//               allow_interrupt: false,
//               tool_uuids: [] as string[]
//             },
//             measured: { width: 400, height: 219 },
//             selected: false
//           }
//         ],
//         edges: [],
//         viewport: { x: 245.75, y: 344, zoom: 0.75 }
//       }
//     };

//     const startCallNodeData = workflowPayload.workflow_definition.nodes[0].data;
//     const globalNodeData = workflowPayload.workflow_definition.nodes[1].data;

//     const contactsAddon = assistant.addons.find(
//       a => a.addonSlug === 'contacts' && a.status === 'ACTIVE'
//     );
//     if (contactsAddon) {
//       const saveContactUuid = generateDeterministicUUID(`save_contact-${dograhAgentId}`);
//       const dynamicSaveContactTool = `save_contact_${dograhAgentId}`;

//       const saveContactDef = {
//         schema_version: 1, type: "http_api",
//         config: {
//           method: "POST",
//           url: `https://panel.emait.ir/api/v1/integrations/execute-tool/${dograhAgentId}?phone={{caller_number}}`,
//           headers: null, credential_uuid: null,
//           parameters: [{ name: "name", type: "string", description: "نام کاربر یا تماس‌گیرنده", required: true }],
//           preset_parameters: null, timeout_ms: 5000, customMessage: null, customMessageType: "text", customMessageRecordingId: null, body_template: null
//         }
//       };

//       const escapedSaveContactJson = JSON.stringify(saveContactDef).replace(/'/g, "''");
//       const saveContactSql = `
//         INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
//         VALUES ('${saveContactUuid}', 2, '${dynamicSaveContactTool}', 'ذخیره کردن نام و شماره تماس مشتری در دفترچه تلفن و CRM کاربر', 'http_api', 'globe', '#3B82F6', 'active', '${escapedSaveContactJson}', 2, NOW(), NOW())
//         ON CONFLICT (tool_uuid) DO UPDATE
//         SET name = '${dynamicSaveContactTool}', definition = '${escapedSaveContactJson}', updated_at = NOW();
//       `;
//       runDograhQuery(saveContactSql);
//       startCallNodeData.tool_uuids.push(saveContactUuid);
//       globalNodeData.tool_uuids.push(saveContactUuid);

//       const updateMemoryUuid = generateDeterministicUUID(`update_contact_memory-${dograhAgentId}`);
//       const dynamicUpdateMemoryTool = `update_contact_memory_${dograhAgentId}`;

//       const updateMemoryDef = {
//         schema_version: 1, type: "http_api",
//         config: {
//           method: "POST",
//           url: `https://panel.emait.ir/api/v1/integrations/execute-tool/${dograhAgentId}?phone={{caller_number}}`,
//           headers: null, credential_uuid: null,
//           parameters: [
//             { name: "permanent_profile", type: "string", description: "شناسنامه و فکت‌های ماندگار مشتری", required: true },
//             { name: "last_interaction", type: "string", description: "خلاصه تماس جاری", required: true },
//             { name: "next_step", type: "string", description: "اقدام بعدی", required: false }
//           ],
//           preset_parameters: null, timeout_ms: 5000, customMessage: null, customMessageType: "text", customMessageRecordingId: null, body_template: null
//         }
//       };

//       const escapedMemoryDefJson = JSON.stringify(updateMemoryDef).replace(/'/g, "''");
//       const updateMemorySql = `
//         INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
//         VALUES ('${updateMemoryUuid}', 2, '${dynamicUpdateMemoryTool}', 'بروزرسانی شناسنامه و حافظه CRM', 'http_api', 'globe', '#3B82F6', 'active', '${escapedMemoryDefJson}', 2, NOW(), NOW())
//         ON CONFLICT (tool_uuid) DO UPDATE
//         SET name = '${dynamicUpdateMemoryTool}', definition = '${escapedMemoryDefJson}', updated_at = NOW();
//       `;
//       runDograhQuery(updateMemorySql);
//       startCallNodeData.tool_uuids.push(updateMemoryUuid);
//       globalNodeData.tool_uuids.push(updateMemoryUuid);

//       compiledPrompt += `\n\n[دستورالعمل سیستم ثبت اطلاعات و حافظه هوشمند - الزامی]:
// - نام مشتری: {{caller_name}}
// - شناسنامه دائمی: {{permanent_profile}}
// - خلاصه آخرین گفتگو: {{last_interaction}}
// - اگر تماس تلفنی و جدید است ({{is_known}} برابر با 'false')، نام را بپرس و با ${dynamicSaveContactTool} ثبت کن.
// - به محض اینکه مشتری خواسته‌اش را مطرح کرد یا سفارشی داد، بلافاصله ابزار ${dynamicUpdateMemoryTool} را اجرا کن:
// ۱. در permanent_profile: فکت‌های قبلی {{permanent_profile}} را حفظ کن و نکات جدید را اضافه کن.
// ۲. در last_interaction: خلاصه تماس جاری را بنویس.
// ۳. در next_step: اقدام بعدی را بنویس.`;
//     }

// const isWooActive = 
//       assistant.plugins.some(p => p.pluginSlug === 'woocommerce' && p.isActive) ||
//       assistant.addons.some(a => a.addonSlug === 'woocommerce' && a.status === 'ACTIVE');

//     if (isWooActive) {
//       const checkProductUuid = generateDeterministicUUID(`check_product-${dograhAgentId}`);
//       const dynamicToolName = `check_product_${dograhAgentId}`;

//       const toolDefinition = {
//         schema_version: 1, type: "http_api",
//         config: {
//           method: "POST", url: `https://panel.emait.ir/api/v1/integrations/execute-tool/${dograhAgentId}`,
//           headers: null, credential_uuid: null,
//           parameters: [
//             { 
//               name: "product_name", 
//               type: "string", 
//               description: "نام محصول یا کلمه 'لیست' برای دریافت محصولات جدید", 
//               required: true 
//             }
//           ],
//           preset_parameters: null, timeout_ms: 6000, 
//           customMessage: "یک لحظه اجازه بدید بررسی کنم...", 
//           customMessageType: "text", customMessageRecordingId: null, body_template: null
//         }
//       };

//       const escapedDefJson = JSON.stringify(toolDefinition).replace(/'/g, "''");
//       const sql = `
//         INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
//         VALUES ('${checkProductUuid}', 2, '${dynamicToolName}', 'استعلام محصولات و منوی فروشگاه اینترنتی', 'http_api', 'globe', '#3B82F6', 'active', '${escapedDefJson}', 2, NOW(), NOW())
//         ON CONFLICT (tool_uuid) DO UPDATE
//         SET name = '${dynamicToolName}', definition = '${escapedDefJson}', updated_at = NOW();
//       `;
//       runDograhQuery(sql);

//       startCallNodeData.tool_uuids.push(checkProductUuid);
//       globalNodeData.tool_uuids.push(checkProductUuid);

//       // 🧠 پرامپت استاندارد، مکالمه‌ای و دقیق فروشگاه
// // ⚡ پرامپت فوق‌العاده سبک و متمرکز برای جلوگیری از گیج شدن دستیار
//       compiledPrompt += `\n\n[ابزار فروشگاه]:
// - برای سوالات کلی («محصولات چی دارید»، «لیست کالاها»، «منو»): ابزار ${dynamicToolName} را با product_name="لیست" اجرا کن.
// - برای استعلام قیمت یا موجودی یک کالای خاص: ابزار ${dynamicToolName} را با نام خالص کالا اجرا کن.
// - هرگز قیمت یا موجودی از خودت حدس نزن و فقط طبق نتیجه ابزار جواب بده.`;
//  }






//     const bookingAddon = assistant.addons.find(
//       a => a.addonSlug === 'booking' && a.status === 'ACTIVE'
//     );
//     if (bookingAddon) {
//       const checkSlotsUuid = generateDeterministicUUID(`check_slots-${dograhAgentId}`);
//       const dynamicCheckSlotsTool = `check_slots_${dograhAgentId}`;

//       const bookApptUuid = generateDeterministicUUID(`book_appointment-${dograhAgentId}`);
//       const dynamicBookTool = `book_appointment_${dograhAgentId}`;

//       const checkSlotsDef = {
//         schema_version: 1, type: "http_api",
//         config: {
//           method: "POST", url: `https://panel.emait.ir/api/v1/integrations/execute-tool/${dograhAgentId}`,
//           headers: null, credential_uuid: null,
//           parameters: [{ name: "date", type: "string", description: "تاریخ نوبت به شمسی", required: true }],
//           preset_parameters: null, timeout_ms: 5000, customMessage: "یک لحظه اجازه بدید تقویم و ساعت‌های خالی را چک کنم", customMessageType: "text", customMessageRecordingId: null, body_template: null
//         }
//       };
//       const checkSlotsSql = `
//         INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
//         VALUES ('${checkSlotsUuid}', 2, '${dynamicCheckSlotsTool}', 'بررسی ساعت‌های خالی تقویم', 'http_api', 'globe', '#3B82F6', 'active', '${JSON.stringify(checkSlotsDef).replace(/'/g, "''")}', 2, NOW(), NOW())
//         ON CONFLICT (tool_uuid) DO UPDATE
//         SET name = '${dynamicCheckSlotsTool}', definition = '${JSON.stringify(checkSlotsDef).replace(/'/g, "''")}', updated_at = NOW();
//       `;
//       runDograhQuery(checkSlotsSql);
//       startCallNodeData.tool_uuids.push(checkSlotsUuid);
//       globalNodeData.tool_uuids.push(checkSlotsUuid);

//       const bookApptDef = {
//         schema_version: 1, type: "http_api",
//         config: {
//           method: "POST", url: `https://panel.emait.ir/api/v1/integrations/execute-tool/${dograhAgentId}?phone={{caller_number}}`,
//           headers: null, credential_uuid: null,
//           parameters: [
//             { name: "date", type: "string", description: "تاریخ نوبت به شمسی", required: true },
//             { name: "time", type: "string", description: "ساعت نوبت تایید شده", required: true },
//             { name: "name", type: "string", description: "نام مشتری", required: false },
//             { name: "phone", type: "string", description: "شماره همراه مشتری", required: false }
//           ],
//           preset_parameters: null, timeout_ms: 5000, customMessage: null, customMessageType: "text", customMessageRecordingId: null, body_template: null
//         }
//       };
//       const bookApptSql = `
//         INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
//         VALUES ('${bookApptUuid}', 2, '${dynamicBookTool}', 'ثبت قطعی نوبت در تقویم', 'http_api', 'globe', '#3B82F6', 'active', '${JSON.stringify(bookApptDef).replace(/'/g, "''")}', 2, NOW(), NOW())
//         ON CONFLICT (tool_uuid) DO UPDATE
//         SET name = '${dynamicBookTool}', definition = '${JSON.stringify(bookApptDef).replace(/'/g, "''")}', updated_at = NOW();
//       `;
//       runDograhQuery(bookApptSql);
//       startCallNodeData.tool_uuids.push(bookApptUuid);
//       globalNodeData.tool_uuids.push(bookApptUuid);

//       compiledPrompt += `\n\n[دستورالعمل سیستم تقویم و رزرواسیون صوتی]:
// - هرگز از خودت ساعت خالی پیشنهاد نده!
// - فرآیند دقیق نوبت‌دهی:
//   ۱. وقتی مشتری روزی را خواست، تاریخ عددی شمسی آن را محاسبه کن.
//   ۲. فوراً ابزار ${dynamicCheckSlotsTool} را با پارامتر date اجرا کن.
//   ۳. ساعت‌های خالی مجاز را اعلام کن.
//   ۴. پس از تایید مشتری، ابزار ${dynamicBookTool} را با تاریخ، ساعت، نام و شماره تلفن اجرا کن تا ثبت شود.`;
//     }

//     const restaurantAddon = assistant.addons.find(
//       a => a.addonSlug === 'restaurant' && a.status === 'ACTIVE'
//     );
//     if (restaurantAddon) {
//       const topMenuItems = await prisma.menuItem.findMany({
//         where: { assistantId: assistant.id, isAvailable: true },
//         take: 5,
//         orderBy: { createdAt: 'asc' }
//       });

//       let topMenuPromptText = '';
//       if (topMenuItems.length > 0) {
//         topMenuPromptText = '\n[منوی اصلی و پرفروش کافه رستوران (قیمت‌های قطعی)]:\n' + 
//           topMenuItems.map((item, idx) => `${idx + 1}. ${item.name} - قیمت: ${Number(item.price).toLocaleString('fa-IR')} تومان ${item.description ? '(' + item.description + ')' : ''}`).join('\n');
//       }

//       const checkMenuUuid = generateDeterministicUUID(`check_menu-${dograhAgentId}`);
//       const dynamicCheckMenuTool = `check_menu_${dograhAgentId}`;

//       const checkMenuDef = {
//         schema_version: 1, type: "http_api",
//         config: {
//           method: "POST", url: `https://panel.emait.ir/api/v1/integrations/execute-tool/${dograhAgentId}`,
//           headers: null, credential_uuid: null,
//           parameters: [
//             { name: "query", type: "string", description: "نام غذا یا نوشیدنی یا عبارت 'منو کامل'", required: false }
//           ],
//           preset_parameters: null, timeout_ms: 4500, customMessage: "یک لحظه اجازه بدید منو رو بررسی کنم", customMessageType: "text", customMessageRecordingId: null, body_template: null
//         }
//       };

//       const checkMenuSql = `
//         INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
//         VALUES ('${checkMenuUuid}', 2, '${dynamicCheckMenuTool}', 'استعلام سایر غذاهای منوی رستوران', 'http_api', 'globe', '#3B82F6', 'active', '${JSON.stringify(checkMenuDef).replace(/'/g, "''")}', 2, NOW(), NOW())
//         ON CONFLICT (tool_uuid) DO UPDATE
//         SET name = '${dynamicCheckMenuTool}', definition = '${JSON.stringify(checkMenuDef).replace(/'/g, "''")}', updated_at = NOW();
//       `;
//       runDograhQuery(checkMenuSql);
//       startCallNodeData.tool_uuids.push(checkMenuUuid);
//       globalNodeData.tool_uuids.push(checkMenuUuid);

//       const submitOrderUuid = generateDeterministicUUID(`submit_order-${dograhAgentId}`);
//       const dynamicSubmitOrderTool = `submit_order_${dograhAgentId}`;

//       const submitOrderDef = {
//         schema_version: 1, type: "http_api",
//         config: {
//           method: "POST", url: `https://panel.emait.ir/api/v1/integrations/execute-tool/${dograhAgentId}?phone={{caller_number}}`,
//           headers: null, credential_uuid: null,
//           parameters: [
//             { name: "items", type: "string", description: "اقلام و تعداد سفارش", required: true },
//             { name: "total_amount", type: "number", description: "مبلغ کل سفارش به تومان", required: true },
//             { name: "customer_name", type: "string", description: "نام مشتری", required: false },
//             { name: "address", type: "string", description: "آدرس تحویل", required: false }
//           ],
//           preset_parameters: null, timeout_ms: 5000, customMessage: null, customMessageType: "text", customMessageRecordingId: null, body_template: null
//         }
//       };

//       const submitOrderSql = `
//         INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
//         VALUES ('${submitOrderUuid}', 2, '${dynamicSubmitOrderTool}', 'ثبت سفارش غذا در رستوران', 'http_api', 'globe', '#3B82F6', 'active', '${JSON.stringify(submitOrderDef).replace(/'/g, "''")}', 2, NOW(), NOW())
//         ON CONFLICT (tool_uuid) DO UPDATE
//         SET name = '${dynamicSubmitOrderTool}', definition = '${JSON.stringify(submitOrderDef).replace(/'/g, "''")}', updated_at = NOW();
//       `;
//       runDograhQuery(submitOrderSql);
//       startCallNodeData.tool_uuids.push(submitOrderUuid);
//       globalNodeData.tool_uuids.push(submitOrderUuid);

//       compiledPrompt += `\n\n[دستورالعمل سیستم رستوران و سفارش غذا]:
//     ${topMenuPromptText}
//     - اگر مشتری غذایی خارج از لیست بالا خواست، یا پرسید «دیگه چی دارید؟»، بدون حدس زدن سریعاً ابزار ${dynamicCheckMenuTool} را اجرا کن تا لیست بقیه غذاها را از سیستم بگیری.
//     - فرآیند ثبت سفارش:
//       ۱. اقلام و تعداد درخواستی مشتری را تایید کن.
//       ۲. مبلغ کل را محاسبه کرده و به مشتری بگو.
//       ۳. اگر ارسال با پیک است، آدرس را بپرس.
//       ۴. بلافاصله ابزار ${dynamicSubmitOrderTool} را با اقلام، مبلغ کل و آدرس اجرا کن تا سفارش ثبت شود.`;
//         }

//     startCallNodeData.prompt = compiledPrompt;

//     await axios.put(
//       `${ENV.DOGRAH_API_URL}/api/v1/workflow/${dograhAgentId}`,
//       workflowPayload,
//       headers
//     );

//     await axios.post(
//       `${ENV.DOGRAH_API_URL}/api/v1/workflow/${dograhAgentId}/publish`,
//       {},
//       headers
//     ).catch(() => {});

//     console.log(`🚀 [DOGRAH COMPILER SUCCESS] دستیار صوتی ${assistant.name} با تمام ابزارها منتشر گردید.`);
//   }















  



//   async getEmbedCode(userId: string, id: string) {
//     const assistant = await prisma.assistant.findFirst({
//       where: { id, userId },
//     });

//     if (!assistant) throw new Error('دستیار یافت نشد.');
//     if (assistant.status !== AssistantStatus.APPROVED || !assistant.dograhAgentId) {
//       throw new Error('دستیار هنوز تایید نشده است یا فعال نیست.');
//     }

//     const dograhId = assistant.dograhAgentId;
//     const dograhApiUrl = ENV.DOGRAH_API_URL.replace(/\/$/, '');
//     let token = '';

//     if (ENV.DOGRAH_API_KEY && ENV.DOGRAH_API_KEY !== 'your-dograh-secret-api-key-here') {
//       try {
//         const res = await axios.post(
//           `${dograhApiUrl}/api/v1/workflow/${dograhId}/embed-token`,
//           { allowed_domains: null, expires_in_days: 365, settings: {} },
//           { headers: { 'X-API-Key': ENV.DOGRAH_API_KEY, 'Content-Type': 'application/json' } }
//         );
//         if (res.data?.token) {
//           token = res.data.token;
//         }
//       } catch (err: any) {}
//     }

//     const scriptSnippet = `<!-- EmaPanel Voice Assistant Widget -->
// <script>
//   (function(d, s, id) {
//     var js, fjs = d.getElementsByTagName(s)[0];
//     if (d.getElementById(id)) return;
//     js = d.createElement(s); js.id = id;
//     js.src = 'https://panel.emait.ir/widget.js?token=${token}&environment=production&apiEndpoint=${dograhApiUrl}';
//     js.setAttribute('data-dograh-context', JSON.stringify({
//       page_url: window.location.href,
//       today: new Date().toLocaleDateString('fa-IR-u-nu-latn')
//     }));
//     js.async = true;
//     fjs.parentNode.insertBefore(js, fjs);
//   }(document, 'script', 'ema-widget'));
// </script>`;

//     return {
//       dograhAgentId: dograhId,
//       scriptSnippet,
//       iframeSnippet: `<iframe src="${dograhApiUrl}/agent/${dograhId}" allow="microphone" width="100%" height="600" style="border:none;border-radius:16px;"></iframe>`,
//       directUrl: `${dograhApiUrl}/agent/${dograhId}`,
//     };
//   }
// }


