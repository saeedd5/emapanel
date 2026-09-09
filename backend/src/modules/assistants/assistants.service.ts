
// import { prisma } from '../../utils/prisma';
// import { AssistantStatus, VoiceType } from '@prisma/client';
// import axios from 'axios';
// import fs from 'fs';
// import path from 'path';
// import crypto from 'crypto';
// import { execSync } from 'child_process';
// import { ENV } from '../../config/env';

// // متد کمکی برای اجرای امن کوئری‌ها مستقیم در دیتابیس داکر دگراه
// function runDograhQuery(sql: string) {
//   const tempFilePath = path.join('/tmp', `dograh-query-${Date.now()}.sql`);
//   try {
//     fs.writeFileSync(tempFilePath, sql, 'utf-8');
//     execSync(`docker exec -i dograh-postgres-1 psql -U postgres -d postgres -f - < ${tempFilePath}`, { stdio: 'ignore' });
//   } catch (err: any) {
//     console.error('⚠️ [DOGRAH DB ERROR]:', err.message);
//   } finally {
//     if (fs.existsSync(tempFilePath)) {
//       fs.unlinkSync(tempFilePath);
//     }
//   }
// }

// // تولید UUID یکتای ثابت برای هر ابزار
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
//     return prisma.assistant.create({
//       data: {
//         userId,
//         name: data.name,
//         greeting: data.greeting,
//         prompt: data.prompt,
//         voiceType: data.voiceType,
//         status: AssistantStatus.PENDING,
//       },
//     });
//   }

//   async getUserAssistants(userId: string) {
//     return prisma.assistant.findMany({
//       where: { userId },
//       orderBy: { createdAt: 'desc' },
//     });
//   }

//   async updateRequest(userId: string, id: string, data: { name?: string; greeting?: string; prompt?: string; voiceType?: VoiceType }) {
//     const request = await prisma.assistant.findUnique({ where: { id } });

//     if (!request || request.userId !== userId) {
//       throw new Error('دستیار یافت نشد یا دسترسی مجاز نیست.');
//     }

//     const updated = await prisma.assistant.update({
//       where: { id },
//       data: {
//         ...data,
//         status: AssistantStatus.PENDING,
//       },
//     });

//     return updated;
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

//   // 🛡️ تایید هوشمند ادمین: ثبت دستیار در دگراه و سپس فراخوانی کامپایلر
//   async approveRequest(id: string) {
//     const request = await prisma.assistant.findUnique({
//       where: { id },
//       include: { user: true, addons: true },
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
//                     add_global_prompt: true,
//                     delayed_start: false,
//                     is_start: true,
//                     extraction_enabled: false,
//                     greeting_type: "text",
//                     greeting: request.greeting,
//                     delayed_start_duration: 2,
//                     pre_call_fetch_mode: "disabled",
//                     pre_call_fetch_url: null,
//                     invalid: false,
//                     validationMessage: null,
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

//   // رد درخواست دستیار توسط ادمین
//   async rejectRequest(id: string) {
//     const request = await prisma.assistant.findUnique({ where: { id } });
//     if (!request) throw new Error('درخواست یافت نشد.');

//     return prisma.assistant.update({
//       where: { id },
//       data: { status: AssistantStatus.REJECTED },
//     });
//   }

//   // 🚀 ارکستراتور و کامپایلر پویای ابزارها، پرامپت‌ها و لایسنس‌های دستیار صوتی
//   async compileAndPublishWorkflow(assistantId: string) {
//     const assistant = await prisma.assistant.findUnique({
//       where: { id: assistantId },
//       include: { user: true, addons: true },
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

//     // ۱. ساختاربندی ورک‌فلو فقط با ۲ گره اصلی (startCall و globalNode) بدون ساختار پیوند پیچیده
//     const workflowPayload = {
//       name: `${assistant.name} - ${assistant.user.phoneNumber}`,
//       workflow_definition: {
//         nodes: [
//           {
//             id: "1",
//             type: "startCall",
//             position: { x: 175, y: 60 },
//             data: {
//               prompt: "", // در انتهای پردازش لایسنس‌ها مقداردهی می‌شود
//               name: "start call",
//               allow_interrupt: true,
//               add_global_prompt: true,
//               delayed_start: false,
//               is_start: true,
//               extraction_enabled: false,
//               greeting_type: "text",
//               greeting: assistant.greeting,
//               delayed_start_duration: 2,
//               pre_call_fetch_mode: "disabled",
//               pre_call_fetch_url: null as string | null,
//               invalid: false,
//               validationMessage: null,
//               tool_uuids: [] as string[] // تزریق مستقیم تیک ابزار به گره شروع تماس!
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
//               prompt: "هویت و لحن کلی دستیار هوشمند صوتی.",
//               allow_interrupt: false,
//               tool_uuids: [] as string[] // تزریق مستقیم تیک ابزار به گره گلوبال!
//             },
//             measured: { width: 400, height: 219 },
//             selected: false
//           }
//         ],
//         edges: [], // هیچ پیوند پیچیده‌ای نیاز نیست
//         viewport: { x: 245.75, y: 344, zoom: 0.75 }
//       }
//     };

//     const startCallNodeData = workflowPayload.workflow_definition.nodes[0].data;
//     const globalNodeData = workflowPayload.workflow_definition.nodes[1].data;

//     // ۲. ایجاد ابزارها با شناسه یکتا و داینامیک دستیار در دیتابیس دگراه و الصاق به گره‌ها
    
//     // الف) بررسی لایسنس افزونه مخاطبین
//     const contactsAddon = assistant.addons.find(
//       a => a.addonSlug === 'contacts' && a.status === 'ACTIVE'
//     );
//     if (contactsAddon) {
//       startCallNodeData.pre_call_fetch_mode = "always";
//       startCallNodeData.pre_call_fetch_url = `https://panel.emait.ir/api/v1/integrations/contacts/lookup/${dograhAgentId}`;
      
//       const saveContactUuid = generateDeterministicUUID(`save_contact-${dograhAgentId}`);
//       const dynamicToolName = `save_contact_${dograhAgentId}`; // نام پویای ابزار: save_contact_22

//       const toolDefinition = {
//         schema_version: 1,
//         type: "http_api",
//         config: {
//           method: "POST",
//           url: `https://panel.emait.ir/api/v1/integrations/execute-tool/${dograhAgentId}?phone={{caller_number}}`,
//           headers: null,
//           credential_uuid: null,
//           parameters: [
//             {
//               name: "name",
//               type: "string",
//               description: "نام کاربر یا تماس‌گیرنده",
//               required: true
//             }
//           ],
//           preset_parameters: null,
//           timeout_ms: 5000,
//           customMessage: null,
//           customMessageType: "text",
//           customMessageRecordingId: null,
//           body_template: null
//         }
//       };

//       const escapedDefJson = JSON.stringify(toolDefinition).replace(/'/g, "''");
//       const sql = `
//         INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
//         VALUES ('${saveContactUuid}', 2, '${dynamicToolName}', 'ذخیره کردن نام و شماره تماس مشتری در دفترچه تلفن و CRM کاربر', 'http_api', 'globe', '#3B82F6', 'active', '${escapedDefJson}', 2, NOW(), NOW())
//         ON CONFLICT (tool_uuid) DO UPDATE
//         SET name = '${dynamicToolName}', definition = '${escapedDefJson}', updated_at = NOW();
//       `;
//       runDograhQuery(sql);

//       // الصاق آیدی ابزار به گره شروع تماس و گلوبال (تیک خوردن دو جانبه ابزار!)
//       startCallNodeData.tool_uuids.push(saveContactUuid);
//       globalNodeData.tool_uuids.push(saveContactUuid);

//       // الصاق پرامپت سیستمی با نام پویای ابزار
// // 🧠 الصاق پرامپت سیستمی فوق‌العاده هوشمند (پشتیبانی از وب‌چت، مخاطب آشنا و شماره ناشناس)
//       compiledPrompt += `\n\n[دستورالعمل سیستم ثبت اطلاعات - الزامی و هوشمند]:
// - اگر تماس از وب‌سایت است (متغیر {{phone_number}} برابر با 'وب چت' یا خالی است)، کلاً بیخیال پرسیدن نام و ذخیره مخاطب شو و به هیچ وجه ابزار ${dynamicToolName} را اجرا نکن.
// - اگر تماس تلفنی واقعی است اما مخاطب از قبل برای تو شناخته شده است (متغیر {{is_known}} برابر با 'true' است)، تو نام او را می‌دانی (نام او در متغیر {{caller_name}} است و در سلام اول او را با نام صدا زدی). در این حالت دوباره از او نامش را نپرس و ابزار ${dynamicToolName} را به هیچ وجه اجرا نکن.
// - فقط و فقط اگر تماس تلفنی واقعی است و شماره برای تو کاملاً جدید و ناشناس است (متغیر {{is_known}} برابر با 'false' است)، در اولین فرصت نام و نام خانوادگی مشتری را محترمانه بپرس و به محض اعلام نام، ابزار ${dynamicToolName} را با پارامتر name برابر با نام مشتری فراخوانی کن تا در سیستم ثبت شود.`;
//  }
//     // ب) بررسی لایسنس افزونه اتصال ووکامرس
//     const woocommerceAddon = assistant.addons.find(
//       a => a.addonSlug === 'woocommerce' && a.status === 'ACTIVE'
//     );
//     if (woocommerceAddon) {
//       const checkProductUuid = generateDeterministicUUID(`check_product-${dograhAgentId}`);
//       const dynamicToolName = `check_product_${dograhAgentId}`;

//       const toolDefinition = {
//         schema_version: 1,
//         type: "http_api",
//         config: {
//           method: "POST",
//           url: `https://panel.emait.ir/api/v1/integrations/execute-tool/${dograhAgentId}`,
//           headers: null,
//           credential_uuid: null,
//           parameters: [
//             {
//               name: "product_name",
//               type: "string",
//               description: "نام محصول یا کلمه کلیدی استعلام محصول توسط مشتری",
//               required: true
//             }
//           ],
//           preset_parameters: null,
//           timeout_ms: 5000,
//           customMessage: "بله، اندکی صبر کنید تا استعلام بگیرم",
//           customMessageType: "text",
//           customMessageRecordingId: null,
//           body_template: null
//         }
//       };

//       const escapedDefJson = JSON.stringify(toolDefinition).replace(/'/g, "''");
//       const sql = `
//         INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
//         VALUES ('${checkProductUuid}', 2, '${dynamicToolName}', 'استعلام موجودی و قیمت محصولات فروشگاه ووکامرس بر اساس نام محصول', 'http_api', 'globe', '#3B82F6', 'active', '${escapedDefJson}', 2, NOW(), NOW())
//         ON CONFLICT (tool_uuid) DO UPDATE
//         SET name = '${dynamicToolName}', definition = '${escapedDefJson}', updated_at = NOW();
//       `;
//       runDograhQuery(sql);

//       startCallNodeData.tool_uuids.push(checkProductUuid);
//       globalNodeData.tool_uuids.push(checkProductUuid);
//       compiledPrompt += `\n\n[دستورالعمل سیستم فروشگاه ووکامرس - الزامی]: هرگاه مشتری قیمت یا موجودی محصولی را خواست، با استفاده از ابزار ${dynamicToolName} استعلام بگیر و بر اساس پاسخ دریافتی آن به او اعلام کن.`;
//       console.log(`🔗 [WOO INJECT] ابزار ${dynamicToolName} در دیتابیس دگراه ثبت و تیک آن روشن شد.`);
//     }

//     // ج) بررسی لایسنس افزونه سیستم رزرو نوبت
//     const bookingAddon = assistant.addons.find(
//       a => a.addonSlug === 'booking' && a.status === 'ACTIVE'
//     );
//     if (bookingAddon) {
//       const bookAppointmentUuid = generateDeterministicUUID(`book_appointment-${dograhAgentId}`);
//       const dynamicToolName = `book_appointment_${dograhAgentId}`;

//       const toolDefinition = {
//         schema_version: 1,
//         type: "http_api",
//         config: {
//           method: "POST",
//           url: `https://panel.emait.ir/api/v1/integrations/execute-tool/${dograhAgentId}`,
//           headers: null,
//           credential_uuid: null,
//           parameters: [
//             {
//               name: "date",
//               type: "string",
//               description: "تاریخ نوبت به میلادی یا شمسی اعلام شده توسط مشتری",
//               required: true
//             },
//             {
//               name: "time",
//               type: "string",
//               description: "ساعت ملاقات مورد نظر مشتری",
//               required: true
//             }
//           ],
//           preset_parameters: null,
//           timeout_ms: 5000,
//           customMessage: "بله، یک لحظه نوبت شما را بررسی کنم",
//           customMessageType: "text",
//           customMessageRecordingId: null,
//           body_template: null
//         }
//       };

//       const escapedDefJson = JSON.stringify(toolDefinition).replace(/'/g, "''");
//       const sql = `
//         INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
//         VALUES ('${bookAppointmentUuid}', 2, '${dynamicToolName}', 'ثبت رزرو نوبت یا وقت ملاقات برای مشتری با تاریخ و ساعت دقیق', 'http_api', 'globe', '#3B82F6', 'active', '${escapedDefJson}', 2, NOW(), NOW())
//         ON CONFLICT (tool_uuid) DO UPDATE
//         SET name = '${dynamicToolName}', definition = '${escapedDefJson}', updated_at = NOW();
//       `;
//       runDograhQuery(sql);

//       startCallNodeData.tool_uuids.push(bookAppointmentUuid);
//       globalNodeData.tool_uuids.push(bookAppointmentUuid);
//       compiledPrompt += `\n\n[دستورالعمل سیستم نوبت‌دهی - الزامی]: هرگاه مشتری خواستار رزرو نوبت یا وقت ملاقات شد، تاریخ و ساعت دقیق را بپرس و با ابزار ${dynamicToolName} آن را ثبت کن.`;
//       console.log(`🔗 [BOOKING INJECT] ابزار ${dynamicToolName} در دیتابیس دگراه ثبت و تیک آن روشن شد.`);
//     }

//     // قرار دادن پرامپت نهایی در نود شروع تماس دگراه (که تنها گره جریان مکالمه است)
//     startCallNodeData.prompt = compiledPrompt;

//     // ۳. ارسال ساختار ۲ گره استاندارد به دگراه
//     await axios.put(
//       `${ENV.DOGRAH_API_URL}/api/v1/workflow/${dograhAgentId}`,
//       workflowPayload,
//       headers
//     );

//     // ۴. انتشار نسخه جدید
//     await axios.post(
//       `${ENV.DOGRAH_API_URL}/api/v1/workflow/${dograhAgentId}/publish`,
//       {},
//       headers
//     ).catch(() => {});

//     console.log(`🚀 [DOGRAH COMPILER SUCCESS] دستیار صوتی ${assistant.name} با ۲ گره ساده، ابزار فعال و تیک‌های کاملاً روشن منتشر گردید.`);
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
//       today: new Date().toISOString().slice(0, 10)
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



//آخری
// import { prisma } from '../../utils/prisma';
// import { AssistantStatus, VoiceType } from '@prisma/client';
// import axios from 'axios';
// import fs from 'fs';
// import path from 'path';
// import crypto from 'crypto';
// import { execSync } from 'child_process';
// import { ENV } from '../../config/env';

// // متد کمکی برای اجرای امن کوئری‌ها مستقیم در دیتابیس داکر دگراه
// function runDograhQuery(sql: string) {
//   const tempFilePath = path.join('/tmp', `dograh-query-${Date.now()}.sql`);
//   try {
//     fs.writeFileSync(tempFilePath, sql, 'utf-8');
//     execSync(`docker exec -i dograh-postgres-1 psql -U postgres -d postgres -f - < ${tempFilePath}`, { stdio: 'ignore' });
//   } catch (err: any) {
//     console.error('⚠️ [DOGRAH DB ERROR]:', err.message);
//   } finally {
//     if (fs.existsSync(tempFilePath)) {
//       fs.unlinkSync(tempFilePath);
//     }
//   }
// }

// // تولید UUID یکتای ثابت برای هر ابزار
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
//     return prisma.assistant.create({
//       data: {
//         userId,
//         name: data.name,
//         greeting: data.greeting,
//         prompt: data.prompt,
//         voiceType: data.voiceType,
//         status: AssistantStatus.PENDING,
//       },
//     });
//   }

//   async getUserAssistants(userId: string) {
//     return prisma.assistant.findMany({
//       where: { userId },
//       orderBy: { createdAt: 'desc' },
//     });
//   }

//   async updateRequest(userId: string, id: string, data: { name?: string; greeting?: string; prompt?: string; voiceType?: VoiceType }) {
//     const request = await prisma.assistant.findUnique({ where: { id } });

//     if (!request || request.userId !== userId) {
//       throw new Error('دستیار یافت نشد یا دسترسی مجاز نیست.');
//     }

//     const updated = await prisma.assistant.update({
//       where: { id },
//       data: {
//         ...data,
//         status: AssistantStatus.PENDING,
//       },
//     });

//     return updated;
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

//   // رد درخواست دستیار توسط ادمین
//   async rejectRequest(id: string) {
//     const request = await prisma.assistant.findUnique({ where: { id } });
//     if (!request) throw new Error('درخواست یافت نشد.');

//     return prisma.assistant.update({
//       where: { id },
//       data: { status: AssistantStatus.REJECTED },
//     });
//   }

//   // 🛡️ تایید هوشمند ادمین: ثبت دستیار در دگراه و سپس فراخوانی کامپایلر
//   async approveRequest(id: string) {
//     const request = await prisma.assistant.findUnique({
//       where: { id },
//       include: { user: true, addons: true },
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
//                     add_global_prompt: true,
//                     delayed_start: false,
//                     is_start: true,
//                     extraction_enabled: false,
//                     greeting_type: "text",
//                     greeting: request.greeting,
//                     delayed_start_duration: 2,
//                     pre_call_fetch_mode: "disabled",
//                     pre_call_fetch_url: null,
//                     invalid: false,
//                     validationMessage: null,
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

//   // 🚀 ارکستراتور و کامپایلر پویای ابزارها، پرامپت‌ها و لایسنس‌های دستیار صوتی
//   async compileAndPublishWorkflow(assistantId: string) {
//     const assistant = await prisma.assistant.findUnique({
//       where: { id: assistantId },
//       include: { user: true, addons: true },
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

//     // ۱. ساختاربندی ورک‌فلو فقط با ۲ گره اصلی (startCall و globalNode) بدون ساختار پیوند پیچیده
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
//               add_global_prompt: true,
//               delayed_start: false,
//               is_start: true,
//               extraction_enabled: false,
//               greeting_type: "text",
//               greeting: assistant.greeting,
//               delayed_start_duration: 2,
//               pre_call_fetch_mode: "disabled",
//               pre_call_fetch_url: null as string | null,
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
//               prompt: "",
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

//     // ۲. بررسی و ایجاد ابزارها در دیتابیس دگراه و الصاق به گره‌ها

//     // الف) افزونه مخاطبین
//     const contactsAddon = assistant.addons.find(
//       a => a.addonSlug === 'contacts' && a.status === 'ACTIVE'
//     );
//     if (contactsAddon) {
//       startCallNodeData.pre_call_fetch_mode = "always";
//       startCallNodeData.pre_call_fetch_url = `https://panel.emait.ir/api/v1/integrations/contacts/lookup/${dograhAgentId}`;
      
//       const saveContactUuid = generateDeterministicUUID(`save_contact-${dograhAgentId}`);
//       const dynamicToolName = `save_contact_${dograhAgentId}`;

//       const toolDefinition = {
//         schema_version: 1,
//         type: "http_api",
//         config: {
//           method: "POST",
//           url: `https://panel.emait.ir/api/v1/integrations/execute-tool/${dograhAgentId}?phone={{caller_number}}`,
//           headers: null,
//           credential_uuid: null,
//           parameters: [
//             {
//               name: "name",
//               type: "string",
//               description: "نام کاربر یا تماس‌گیرنده",
//               required: true
//             }
//           ],
//           preset_parameters: null,
//           timeout_ms: 5000,
//           customMessage: null,
//           customMessageType: "text",
//           customMessageRecordingId: null,
//           body_template: null
//         }
//       };

//       const escapedDefJson = JSON.stringify(toolDefinition).replace(/'/g, "''");
//       const sql = `
//         INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
//         VALUES ('${saveContactUuid}', 2, '${dynamicToolName}', 'ذخیره کردن نام و شماره تماس مشتری در دفترچه تلفن و CRM کاربر', 'http_api', 'globe', '#3B82F6', 'active', '${escapedDefJson}', 2, NOW(), NOW())
//         ON CONFLICT (tool_uuid) DO UPDATE
//         SET name = '${dynamicToolName}', definition = '${escapedDefJson}', updated_at = NOW();
//       `;
//       runDograhQuery(sql);

//       startCallNodeData.tool_uuids.push(saveContactUuid);
//       globalNodeData.tool_uuids.push(saveContactUuid);

//  // 🧠 آموزش هوش زمانی و محاسبات تاریخ شمسی به ربات
// // 🧠 ممنوعیت تاریخ میلادی و اجبار کامل به بیان و ثبت تاریخ‌های هجری شمسی
//       compiledPrompt += `\n\n[دستورالعمل سیستم تقویم و رزرواسیون صوتی - الزامی و اکیداً شمسی]:
// - تقویم کاری ما فقط و فقط تقویم رسمی هجری شمسی ایران است. استفاده یا بیان هرگونه تاریخ، ماه یا سال میلادی (مانند سپتامبر، ۲۰۲۶ و...) مطلقاً ممنوع است و در سیستم ما وجود ندارد!
// - زمان دقیق جاری: امروز {{today_weekday}} {{today_day_num}} {{today_month_name}} سال {{today_year}} (تاریخ عددی شمسی: {{today_date}}) و ساعت فعلی {{current_time}} است.
// - در گفتگو با مشتری، تاریخ را فقط با روز و ماه شمسی بیان کن (مثال: «چهارشنبه ۱۲ شهریور» یا «پنج‌شنبه ۱۳ شهریور»).
// - برای ثبت نوبت در ابزار ${dynamicToolName}، مقدار فیلد date را حتماً به صورت تاریخ عددی شمسی (مانند "{{today_year}}/06/12") ارسال کن.`;
//     }

//     // ب) افزونه ووکامرس
//     const woocommerceAddon = assistant.addons.find(
//       a => a.addonSlug === 'woocommerce' && a.status === 'ACTIVE'
//     );
//     if (woocommerceAddon) {
//       const checkProductUuid = generateDeterministicUUID(`check_product-${dograhAgentId}`);
//       const dynamicToolName = `check_product_${dograhAgentId}`;

//       const toolDefinition = {
//         schema_version: 1,
//         type: "http_api",
//         config: {
//           method: "POST",
//           url: `https://panel.emait.ir/api/v1/integrations/execute-tool/${dograhAgentId}`,
//           headers: null,
//           credential_uuid: null,
//           parameters: [
//             {
//               name: "product_name",
//               type: "string",
//               description: "نام محصول یا کلمه کلیدی استعلام محصول توسط مشتری",
//               required: true
//             }
//           ],
//           preset_parameters: null,
//           timeout_ms: 5000,
//           customMessage: "بله، اندکی صبر کنید تا استعلام بگیرم",
//           customMessageType: "text",
//           customMessageRecordingId: null,
//           body_template: null
//         }
//       };

//       const escapedDefJson = JSON.stringify(toolDefinition).replace(/'/g, "''");
//       const sql = `
//         INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
//         VALUES ('${checkProductUuid}', 2, '${dynamicToolName}', 'استعلام موجودی و قیمت محصولات فروشگاه ووکامرس بر اساس نام محصول', 'http_api', 'globe', '#3B82F6', 'active', '${escapedDefJson}', 2, NOW(), NOW())
//         ON CONFLICT (tool_uuid) DO UPDATE
//         SET name = '${dynamicToolName}', definition = '${escapedDefJson}', updated_at = NOW();
//       `;
//       runDograhQuery(sql);

//       startCallNodeData.tool_uuids.push(checkProductUuid);
//       globalNodeData.tool_uuids.push(checkProductUuid);
      
//       compiledPrompt += `\n\n[دستورالعمل سیستم فروشگاه ووکامرس - اولویت حیاتی]: به محض اینکه مشتری درباره قیمت، موجودی، رنگ، کد یا مشخصات هر آلبوم یا کاغذ دیواری سوال کرد، بدون حتی ۱ ثانیه معطلی و بدون حدس زدن قیمت، فوراً ابزار صوتی ${dynamicToolName} را با پارامتر product_name فراخوانی کن تا قیمت واقعی را از سایت استعلام بگیری. تو مجاز نیستی بدون ابزار قیمت بدهی.`;
//       console.log(`🔗 [WOO INJECT] ابزار ${dynamicToolName} ثبت و پرامپت دستوری الصاق شد.`);
//     }

//     // ج) افزونه رزرو نوبت
//     const bookingAddon = assistant.addons.find(
//       a => a.addonSlug === 'booking' && a.status === 'ACTIVE'
//     );
//     if (bookingAddon) {
//       const bookAppointmentUuid = generateDeterministicUUID(`book_appointment-${dograhAgentId}`);
//       const dynamicToolName = `book_appointment_${dograhAgentId}`;

//       const toolDefinition = {
//         schema_version: 1,
//         type: "http_api",
//         config: {
//           method: "POST",
//           url: `https://panel.emait.ir/api/v1/integrations/execute-tool/${dograhAgentId}`,
//           headers: null,
//           credential_uuid: null,
//           parameters: [
//             {
//               name: "date",
//               type: "string",
//               description: "تاریخ نوبت به میلادی یا شمسی اعلام شده توسط مشتری",
//               required: true
//             },
//             {
//               name: "time",
//               type: "string",
//               description: "ساعت ملاقات مورد نظر مشتری",
//               required: true
//             }
//           ],
//           preset_parameters: null,
//           timeout_ms: 5000,
//           customMessage: "بله، یک لحظه نوبت شما را بررسی کنم",
//           customMessageType: "text",
//           customMessageRecordingId: null,
//           body_template: null
//         }
//       };

//       const escapedDefJson = JSON.stringify(toolDefinition).replace(/'/g, "''");
//       const sql = `
//         INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
//         VALUES ('${bookAppointmentUuid}', 2, '${dynamicToolName}', 'ثبت رزرو نوبت یا وقت ملاقات برای مشتری با تاریخ و ساعت دقیق', 'http_api', 'globe', '#3B82F6', 'active', '${escapedDefJson}', 2, NOW(), NOW())
//         ON CONFLICT (tool_uuid) DO UPDATE
//         SET name = '${dynamicToolName}', definition = '${escapedDefJson}', updated_at = NOW();
//       `;
//       runDograhQuery(sql);

//       startCallNodeData.tool_uuids.push(bookAppointmentUuid);
//       globalNodeData.tool_uuids.push(bookAppointmentUuid);

//       compiledPrompt += `\n\n[دستورالعمل سیستم نوبت‌دهی - الزامی]: هرگاه مشتری خواستار رزرو نوبت یا وقت ملاقات شد، تاریخ و ساعت دقیق را بپرس و با ابزار ${dynamicToolName} آن را ثبت کن.`;
//       console.log(`🔗 [BOOKING INJECT] ابزار ${dynamicToolName} در دیتابیس دگراه ثبت و تیک آن روشن شد.`);
//     }

//     // قرار دادن پرامپت نهایی در هر دو گره برای لود سریع و پیوسته
//     startCallNodeData.prompt = compiledPrompt;
//     globalNodeData.prompt = compiledPrompt;

//     // ۳. ارسال ساختار ۲ گره استاندارد به دگراه
//     await axios.put(
//       `${ENV.DOGRAH_API_URL}/api/v1/workflow/${dograhAgentId}`,
//       workflowPayload,
//       headers
//     );

//     // ۴. انتشار نسخه جدید
//     await axios.post(
//       `${ENV.DOGRAH_API_URL}/api/v1/workflow/${dograhAgentId}/publish`,
//       {},
//       headers
//     ).catch(() => {});

//     console.log(`🚀 [DOGRAH COMPILER SUCCESS] دستیار صوتی ${assistant.name} با موفقیت کامپایل و منتشر شد.`);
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
//       today: new Date().toISOString().slice(0, 10)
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















///// org //////////////
// import { prisma } from '../../utils/prisma';
// import { AssistantStatus, VoiceType } from '@prisma/client';
// import axios from 'axios';
// import fs from 'fs';
// import path from 'path';
// import crypto from 'crypto';
// import { execSync } from 'child_process';
// import { ENV } from '../../config/env';

// // متد کمکی برای اجرای امن کوئری‌ها مستقیم در دیتابیس داکر دگراه
// function runDograhQuery(sql: string) {
//   const tempFilePath = path.join('/tmp', `dograh-query-${Date.now()}.sql`);
//   try {
//     fs.writeFileSync(tempFilePath, sql, 'utf-8');
//     execSync(`docker exec -i dograh-postgres-1 psql -U postgres -d postgres -f - < ${tempFilePath}`, { stdio: 'ignore' });
//   } catch (err: any) {
//     console.error('⚠️ [DOGRAH DB ERROR]:', err.message);
//   } finally {
//     if (fs.existsSync(tempFilePath)) {
//       fs.unlinkSync(tempFilePath);
//     }
//   }
// }

// // تولید UUID یکتای ثابت برای هر ابزار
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
//     return prisma.assistant.create({
//       data: {
//         userId,
//         name: data.name,
//         greeting: data.greeting,
//         prompt: data.prompt,
//         voiceType: data.voiceType,
//         status: AssistantStatus.PENDING,
//       },
//     });
//   }

//   async getUserAssistants(userId: string) {
//     return prisma.assistant.findMany({
//       where: { userId },
//       orderBy: { createdAt: 'desc' },
//     });
//   }

//   async updateRequest(userId: string, id: string, data: { name?: string; greeting?: string; prompt?: string; voiceType?: VoiceType }) {
//     const request = await prisma.assistant.findUnique({ where: { id } });

//     if (!request || request.userId !== userId) {
//       throw new Error('دستیار یافت نشد یا دسترسی مجاز نیست.');
//     }

//     const updated = await prisma.assistant.update({
//       where: { id },
//       data: {
//         ...data,
//         status: AssistantStatus.PENDING,
//       },
//     });

//     return updated;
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

//   // 🛡️ تایید هوشمند ادمین: ثبت دستیار در دگراه و سپس فراخوانی کامپایلر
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
//                     add_global_prompt: true,
//                     delayed_start: false,
//                     is_start: true,
//                     extraction_enabled: false,
//                     greeting_type: "text",
//                     greeting: request.greeting,
//                     delayed_start_duration: 2,
//                     pre_call_fetch_mode: "disabled",
//                     pre_call_fetch_url: null,
//                     invalid: false,
//                     validationMessage: null,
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

//   // رد درخواست دستیار توسط ادمین
//   async rejectRequest(id: string) {
//     const request = await prisma.assistant.findUnique({ where: { id } });
//     if (!request) throw new Error('درخواست یافت نشد.');

//     return prisma.assistant.update({
//       where: { id },
//       data: { status: AssistantStatus.REJECTED },
//     });
//   }

//   // 🚀 ارکستراتور و کامپایلر پویای ابزارها، پرامپت‌ها و لایسنس‌های دستیار صوتی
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

//     // ۱. ساختاربندی ورک‌فلو فقط با ۲ گره اصلی (startCall و globalNode) بدون ساختار پیوند پیچیده
//     const workflowPayload = {
//       name: `${assistant.name} - ${assistant.user.phoneNumber}`,
//       workflow_definition: {
//         nodes: [
//           {
//             id: "1",
//             type: "startCall",
//             position: { x: 175, y: 60 },
//             data: {
//               prompt: "", // در انتهای پردازش افزونه‌ها مقداردهی می‌شود
//               name: "start call",
//               allow_interrupt: true,
//               add_global_prompt: true,
//               delayed_start: false,
//               is_start: true,
//               extraction_enabled: false,
//               greeting_type: "text",
//               greeting: assistant.greeting,
//               delayed_start_duration: 2,
//               pre_call_fetch_mode: "disabled",
//               pre_call_fetch_url: null as string | null,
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
//               prompt: "هویت و لحن کلی دستیار هوشمند صوتی.",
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

//     // ۲. ایجاد ابزارها با شناسه یکتا و داینامیک دستیار در دیتابیس دگراه و الصاق به گره‌ها
    
//     // الف) بررسی افزونه مخاطبین (CRM)
//     const contactsAddon = assistant.addons.find(
//       a => a.addonSlug === 'contacts' && a.status === 'ACTIVE'
//     );
//     if (contactsAddon) {
//       startCallNodeData.pre_call_fetch_mode = "always";
//       startCallNodeData.pre_call_fetch_url = `https://panel.emait.ir/api/v1/integrations/contacts/lookup/${dograhAgentId}`;
      
//       const saveContactUuid = generateDeterministicUUID(`save_contact-${dograhAgentId}`);
//       const dynamicToolName = `save_contact_${dograhAgentId}`;

//       const toolDefinition = {
//         schema_version: 1,
//         type: "http_api",
//         config: {
//           method: "POST",
//           url: `https://panel.emait.ir/api/v1/integrations/execute-tool/${dograhAgentId}?phone={{caller_number}}`,
//           headers: null,
//           credential_uuid: null,
//           parameters: [
//             {
//               name: "name",
//               type: "string",
//               description: "نام کاربر یا تماس‌گیرنده",
//               required: true
//             }
//           ],
//           preset_parameters: null,
//           timeout_ms: 5000,
//           customMessage: null,
//           customMessageType: "text",
//           customMessageRecordingId: null,
//           body_template: null
//         }
//       };

//       const escapedDefJson = JSON.stringify(toolDefinition).replace(/'/g, "''");
//       const sql = `
//         INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
//         VALUES ('${saveContactUuid}', 2, '${dynamicToolName}', 'ذخیره کردن نام و شماره تماس مشتری در دفترچه تلفن و CRM کاربر', 'http_api', 'globe', '#3B82F6', 'active', '${escapedDefJson}', 2, NOW(), NOW())
//         ON CONFLICT (tool_uuid) DO UPDATE
//         SET name = '${dynamicToolName}', definition = '${escapedDefJson}', updated_at = NOW();
//       `;
//       runDograhQuery(sql);

//       startCallNodeData.tool_uuids.push(saveContactUuid);
//       globalNodeData.tool_uuids.push(saveContactUuid);

//       compiledPrompt += `\n\n[دستورالعمل سیستم ثبت اطلاعات - الزامی و هوشمند]:
// - اگر تماس از وب‌سایت است (متغیر {{phone_number}} برابر با 'وب چت' یا خالی است)، کلاً بیخیال پرسیدن نام و ذخیره مخاطب شو و به هیچ وجه ابزار ${dynamicToolName} را اجرا نکن.
// - اگر تماس تلفنی واقعی است اما مخاطب از قبل برای تو شناخته شده است (متغیر {{is_known}} برابر با 'true' است)، تو نام او را می‌دانی (نام او در متغیر {{caller_name}} است و در سلام اول او را با نام صدا زدی). در این حالت دوباره از او نامش را نپرس و ابزار ${dynamicToolName} را به هیچ وجه اجرا نکن.
// - فقط و فقط اگر تماس تلفنی واقعی است و شماره برای تو کاملاً جدید و ناشناس است (متغیر {{is_known}} برابر با 'false' است)، در اولین فرصت نام و نام خانوادگی مشتری را محترمانه بپرس و به محض اعلام نام، ابزار ${dynamicToolName} را با پارامتر name برابر با نام مشتری فراخوانی کن تا در سیستم ثبت شود.`;
//       console.log(`🔗 [CRM INJECT] ابزار ${dynamicToolName} در دیتابیس دگراه ثبت و تیک آن روشن شد.`);
//     }

//     // ب) بررسی اتصال ووکامرس (پشتیبانی هم از فعال‌سازی پلاگین و هم از لایسنس اددان)
//     const isWooActive = 
//       assistant.plugins.some(p => p.pluginSlug === 'woocommerce' && p.isActive) ||
//       assistant.addons.some(a => a.addonSlug === 'woocommerce' && a.status === 'ACTIVE');

//     if (isWooActive) {
//       const checkProductUuid = generateDeterministicUUID(`check_product-${dograhAgentId}`);
//       const dynamicToolName = `check_product_${dograhAgentId}`;

//       const toolDefinition = {
//         schema_version: 1,
//         type: "http_api",
//         config: {
//           method: "POST",
//           url: `https://panel.emait.ir/api/v1/integrations/execute-tool/${dograhAgentId}`,
//           headers: null,
//           credential_uuid: null,
//           parameters: [
//             {
//               name: "product_name",
//               type: "string",
//               description: "نام محصول یا کلمه کلیدی استعلام محصول توسط مشتری",
//               required: true
//             }
//           ],
//           preset_parameters: null,
//           timeout_ms: 5000,
//           customMessage: "بله، اندکی صبر کنید تا استعلام بگیرم",
//           customMessageType: "text",
//           customMessageRecordingId: null,
//           body_template: null
//         }
//       };

//       const escapedDefJson = JSON.stringify(toolDefinition).replace(/'/g, "''");
//       const sql = `
//         INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
//         VALUES ('${checkProductUuid}', 2, '${dynamicToolName}', 'استعلام فروشگاه', 'http_api', 'globe', '#3B82F6', 'active', '${escapedDefJson}', 2, NOW(), NOW())
//         ON CONFLICT (tool_uuid) DO UPDATE
//         SET name = '${dynamicToolName}', definition = '${escapedDefJson}', updated_at = NOW();
//       `;
//       runDograhQuery(sql);

//       startCallNodeData.tool_uuids.push(checkProductUuid);
//       globalNodeData.tool_uuids.push(checkProductUuid);
//       compiledPrompt += `\n\n[دستورالعمل سیستم فروشگاه ووکامرس - اولویت حیاتی]: به محض اینکه مشتری درباره قیمت، موجودی، رنگ، کد یا مشخصات هر آلبوم یا کاغذ دیواری سوال کرد، بدون حتی ۱ ثانیه معطلی و بدون حدس زدن قیمت، فوراً ابزار صوتی ${dynamicToolName} را با پارامتر product_name فراخوانی کن تا قیمت واقعی را از سایت استعلام بگیری. تو مجاز نیستی بدون ابزار قیمت بدهی.`;
//       console.log(`🔗 [WOO INJECT] ابزار ${dynamicToolName} در دیتابیس دگراه ثبت و تیک آن روشن شد.`);
//     }

//     // ج) بررسی لایسنس افزونه سیستم رزرو نوبت
//     const bookingAddon = assistant.addons.find(
//       a => a.addonSlug === 'booking' && a.status === 'ACTIVE'
//     );
//     if (bookingAddon) {
//       const checkSlotsUuid = generateDeterministicUUID(`check_slots-${dograhAgentId}`);
//       const dynamicCheckSlotsTool = `check_slots_${dograhAgentId}`;

//       const bookApptUuid = generateDeterministicUUID(`book_appointment-${dograhAgentId}`);
//       const dynamicBookTool = `book_appointment_${dograhAgentId}`;

//       // ابزار اول: استعلام ساعت‌های خالی روز
//       const checkSlotsDef = {
//         schema_version: 1,
//         type: "http_api",
//         config: {
//           method: "POST",
//           url: `https://panel.emait.ir/api/v1/integrations/execute-tool/${dograhAgentId}`,
//           headers: null,
//           credential_uuid: null,
//           parameters: [
//             {
//               name: "date",
//               type: "string",
//               description: "تاریخ نوبت به شمسی (مثال: 1405/06/12)",
//               required: true
//             }
//           ],
//           preset_parameters: null,
//           timeout_ms: 5000,
//           customMessage: "یک لحظه اجازه بدید تقویم و ساعت‌های خالی را چک کنم",
//           customMessageType: "text",
//           customMessageRecordingId: null,
//           body_template: null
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

//       // ابزار دوم: ثبت قطعی نوبت
//       const bookApptDef = {
//         schema_version: 1,
//         type: "http_api",
//         config: {
//           method: "POST",
//           url: `https://panel.emait.ir/api/v1/integrations/execute-tool/${dograhAgentId}?phone={{caller_number}}`,
//           headers: null,
//           credential_uuid: null,
//           parameters: [
//             {
//               name: "date",
//               type: "string",
//               description: "تاریخ نوبت به شمسی",
//               required: true
//             },
//             {
//               name: "time",
//               type: "string",
//               description: "ساعت نوبت تایید شده",
//               required: true
//             },
//             {
//               name: "name",
//               type: "string",
//               description: "نام مشتری",
//               required: false
//             },
//             {
//               name: "phone",
//               type: "string",
//               description: "شماره همراه مشتری (در صورت تماس از وب)",
//               required: false
//             }
//           ],
//           preset_parameters: null,
//           timeout_ms: 5000,
//           customMessage: null,
//           customMessageType: "text",
//           customMessageRecordingId: null,
//           body_template: null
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

//       // پرامپت نوبت‌دهی
//       compiledPrompt += `\n\n[دستورالعمل سیستم تقویم و رزرواسیون صوتی - الزامی و اکیداً شمسی]:
// - زمان دقیق جاری: امروز {{today_weekday}} {{today_day_num}} {{today_month_name}} سال {{today_year}} (تاریخ عددی شمسی: {{today_date}}) و ساعت فعلی {{current_time}} است.
// - هرگز از خودت ساعت خالی پیشنهاد نده!
// - فرآیند دقیق نوبت‌دهی:
//   ۱. وقتی مشتری روزی را خواست (مثلاً فردا یا شنبه)، تاریخ عددی شمسی آن را محاسبه کن (مثال: "{{today_year}}/06/12").
//   ۲. فوراً ابزار ${dynamicCheckSlotsTool} را با پارامتر date اجرا کن تا ساعت‌های خالیِ واقعی تقویم را از سیستم بگیری.
//   ۳. ساعت‌های خالی مجاز را به مشتری اعلام کن تا یکی را انتخاب کند.
//   ۴. قبل از ثبت نهایی:
//      * اگر تماس از وب است، مطمئن شو نام و شماره همراه مشتری را گرفته‌ای.
//      * اگر تماس تلفنی واقعی است، شماره همراه را داری و نیازی به سوال اضافه نیست.
//   ۵. پس از تایید ساعت توسط مشتری، ابزار ${dynamicBookTool} را با تاریخ، ساعت، نام و شماره تلفن اجرا کن تا ثبت قطعی شود.`;
//     }

//     // قرار دادن پرامپت نهایی در هر دو گره برای لود سریع و پیوسته
//     startCallNodeData.prompt = compiledPrompt;
//     globalNodeData.prompt = compiledPrompt;

//     // ۳. ارسال ساختار ۲ گره استاندارد به دگراه
//     await axios.put(
//       `${ENV.DOGRAH_API_URL}/api/v1/workflow/${dograhAgentId}`,
//       workflowPayload,
//       headers
//     );

//     // ۴. انتشار نسخه جدید
//     await axios.post(
//       `${ENV.DOGRAH_API_URL}/api/v1/workflow/${dograhAgentId}/publish`,
//       {},
//       headers
//     ).catch(() => {});

//     console.log(`🚀 [DOGRAH COMPILER SUCCESS] دستیار صوتی ${assistant.name} با ۲ گره ساده، ابزار فعال و تیک‌های کاملاً روشن منتشر گردید.`);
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






import { prisma } from '../../utils/prisma';
import { AssistantStatus, VoiceType } from '@prisma/client';
import axios from 'axios';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { execSync } from 'child_process';
import { ENV } from '../../config/env';

// متد کمکی برای اجرای امن کوئری‌ها مستقیم در دیتابیس داکر دگراه
function runDograhQuery(sql: string) {
  const tempFilePath = path.join('/tmp', `dograh-query-${Date.now()}.sql`);
  try {
    fs.writeFileSync(tempFilePath, sql, 'utf-8');
    execSync(`docker exec -i dograh-postgres-1 psql -U postgres -d postgres -f - < ${tempFilePath}`, { stdio: 'ignore' });
  } catch (err: any) {
    console.error('⚠️ [DOGRAH DB ERROR]:', err.message);
  } finally {
    if (fs.existsSync(tempFilePath)) {
      fs.unlinkSync(tempFilePath);
    }
  }
}

// تولید UUID یکتای ثابت برای هر ابزار
function generateDeterministicUUID(input: string): string {
  const hash = crypto.createHash('sha1').update(input).digest('hex');
  return [
    hash.substring(0, 8),
    hash.substring(8, 12),
    `4${hash.substring(13, 16)}`,
    `a${hash.substring(17, 20)}`,
    hash.substring(20, 32)
  ].join('-');
}

export class AssistantsService {
  async createRequest(userId: string, data: { name: string; greeting: string; prompt: string; voiceType: VoiceType }) {
    return prisma.assistant.create({
      data: {
        userId,
        name: data.name,
        greeting: data.greeting,
        prompt: data.prompt,
        voiceType: data.voiceType,
        status: AssistantStatus.PENDING,
      },
    });
  }

  async getUserAssistants(userId: string) {
    return prisma.assistant.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async updateRequest(userId: string, id: string, data: { name?: string; greeting?: string; prompt?: string; voiceType?: VoiceType }) {
    const request = await prisma.assistant.findUnique({ where: { id } });

    if (!request || request.userId !== userId) {
      throw new Error('دستیار یافت نشد یا دسترسی مجاز نیست.');
    }

    const updated = await prisma.assistant.update({
      where: { id },
      data: {
        ...data,
        status: AssistantStatus.PENDING,
      },
    });

    return updated;
  }

  async deleteRequest(userId: string, id: string) {
    const request = await prisma.assistant.findUnique({ where: { id } });

    if (!request || request.userId !== userId) {
      throw new Error('دستیار یافت نشد یا دسترسی مجاز نیست.');
    }

    await prisma.assistant.delete({ where: { id } });
    return { message: 'دستیار با موفقیت حذف شد.' };
  }

  async getAdminRequests(status?: AssistantStatus) {
    return prisma.assistant.findMany({
      where: status ? { status } : {},
      include: {
        user: {
          select: { phoneNumber: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  // 🛡️ تایید هوشمند ادمین: ثبت دستیار در دگراه و سپس فراخوانی کامپایلر
  async approveRequest(id: string) {
    const request = await prisma.assistant.findUnique({
      where: { id },
      include: { user: true, addons: true, plugins: true },
    });

    if (!request) throw new Error('درخواست یافت نشد.');

    let dograhAgentId = request.dograhAgentId;

    if (ENV.DOGRAH_API_KEY && ENV.DOGRAH_API_KEY !== 'your-dograh-secret-api-key-here') {
      const headers = {
        headers: {
          'X-API-Key': ENV.DOGRAH_API_KEY,
          'Content-Type': 'application/json',
        }
      };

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
                    prompt: request.prompt,
                    name: "start call",
                    allow_interrupt: true,
                    add_global_prompt: true,
                    delayed_start: false,
                    is_start: true,
                    extraction_enabled: false,
                    greeting_type: "text",
                    greeting: request.greeting,
                    delayed_start_duration: 2,
                    pre_call_fetch_mode: "disabled",
                    pre_call_fetch_url: null,
                    invalid: false,
                    validationMessage: null,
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
            headers
          );

          if (createRes.data?.id || createRes.data?.workflow_id) {
            dograhAgentId = String(createRes.data?.id || createRes.data?.workflow_id);
            console.log(`🆕 [DOGRAH CREATED] دستیار پایه جدید با شناسه ${dograhAgentId} ثبت شد.`);
          }
        } 

        await prisma.assistant.update({
          where: { id },
          data: { dograhAgentId },
        });

        await this.compileAndPublishWorkflow(id);

      } catch (err: any) {
        console.warn('⚠️ [DOGRAH SYNC ERROR]:', err.response?.data || err.message);
      }
    }

    return prisma.assistant.update({
      where: { id },
      data: {
        status: AssistantStatus.APPROVED,
        dograhAgentId: dograhAgentId || '13',
      },
    });
  }

  // رد درخواست دستیار توسط ادمین
  async rejectRequest(id: string) {
    const request = await prisma.assistant.findUnique({ where: { id } });
    if (!request) throw new Error('درخواست یافت نشد.');

    return prisma.assistant.update({
      where: { id },
      data: { status: AssistantStatus.REJECTED },
    });
  }

  // 🚀 ارکستراتور و کامپایلر پویای ابزارها، پرامپت‌ها و لایسنس‌های دستیار صوتی
  async compileAndPublishWorkflow(assistantId: string) {
    const assistant = await prisma.assistant.findUnique({
      where: { id: assistantId },
      include: { user: true, addons: true, plugins: true },
    });

    if (!assistant || !assistant.dograhAgentId) {
      throw new Error('دستیار یافت نشد یا شناسه دگراه ندارد.');
    }

    const dograhAgentId = assistant.dograhAgentId;
    const headers = {
      headers: {
        'X-API-Key': ENV.DOGRAH_API_KEY,
        'Content-Type': 'application/json',
      }
    };

    let compiledPrompt = assistant.prompt;

    // ۱. ساختاربندی ورک‌فلو با ۲ گره اصلی (startCall و globalNode)
    const workflowPayload = {
      name: `${assistant.name} - ${assistant.user.phoneNumber}`,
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
              greeting: assistant.greeting,
              delayed_start_duration: 2,
              pre_call_fetch_mode: "disabled",
              pre_call_fetch_url: null as string | null,
              invalid: false,
              validationMessage: null,
              tool_uuids: [] as string[]
            },
            measured: { width: 400, height: 219 },
            selected: true
          },
          {
            id: "2",
            type: "globalNode",
            position: { x: -360, y: -380 },
            data: {
              name: "Global Node",
              prompt: "هویت و لحن کلی دستیار هوشمند صوتی.",
              allow_interrupt: false,
              tool_uuids: [] as string[]
            },
            measured: { width: 400, height: 219 },
            selected: false
          }
        ],
        edges: [],
        viewport: { x: 245.75, y: 344, zoom: 0.75 }
      }
    };

    const startCallNodeData = workflowPayload.workflow_definition.nodes[0].data;
    const globalNodeData = workflowPayload.workflow_definition.nodes[1].data;

    // ۲. ایجاد ابزارها با شناسه یکتا در دیتابیس دگراه و الصاق به گره‌ها
    
    // الف) بررسی افزونه مخاطبین (CRM + حافظه دولایه دائمی)
    const contactsAddon = assistant.addons.find(
      a => a.addonSlug === 'contacts' && a.status === 'ACTIVE'
    );
    if (contactsAddon) {
      startCallNodeData.pre_call_fetch_mode = "always";
      startCallNodeData.pre_call_fetch_url = `https://panel.emait.ir/api/v1/integrations/contacts/lookup/${dograhAgentId}`;
      
      // ۱. ابزار اول: ذخیره نام کاربر ناشناس
      const saveContactUuid = generateDeterministicUUID(`save_contact-${dograhAgentId}`);
      const dynamicSaveContactTool = `save_contact_${dograhAgentId}`;

      const saveContactDef = {
        schema_version: 1,
        type: "http_api",
        config: {
          method: "POST",
          url: `https://panel.emait.ir/api/v1/integrations/execute-tool/${dograhAgentId}?phone={{caller_number}}`,
          headers: null,
          credential_uuid: null,
          parameters: [
            {
              name: "name",
              type: "string",
              description: "نام کاربر یا تماس‌گیرنده",
              required: true
            }
          ],
          preset_parameters: null,
          timeout_ms: 5000,
          customMessage: null,
          customMessageType: "text",
          customMessageRecordingId: null,
          body_template: null
        }
      };

      const escapedSaveContactJson = JSON.stringify(saveContactDef).replace(/'/g, "''");
      const saveContactSql = `
        INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
        VALUES ('${saveContactUuid}', 2, '${dynamicSaveContactTool}', 'ذخیره کردن نام مشتری در CRM', 'http_api', 'globe', '#3B82F6', 'active', '${escapedSaveContactJson}', 2, NOW(), NOW())
        ON CONFLICT (tool_uuid) DO UPDATE
        SET name = '${dynamicSaveContactTool}', definition = '${escapedSaveContactJson}', updated_at = NOW();
      `;
      runDograhQuery(saveContactSql);
      startCallNodeData.tool_uuids.push(saveContactUuid);
      globalNodeData.tool_uuids.push(saveContactUuid);

      // ۲. 🌟 ابزار دوم: ذخیره حافظه دولایه (فکت‌های ماندگار + آخرین تعامل)
      const updateMemoryUuid = generateDeterministicUUID(`update_contact_memory-${dograhAgentId}`);
      const dynamicUpdateMemoryTool = `update_contact_memory_${dograhAgentId}`;

      const updateMemoryDef = {
        schema_version: 1,
        type: "http_api",
        config: {
          method: "POST",
          url: `https://panel.emait.ir/api/v1/integrations/execute-tool/${dograhAgentId}?phone={{caller_number}}`,
          headers: null,
          credential_uuid: null,
          parameters: [
            {
              name: "permanent_profile",
              type: "string",
              description: "شناسنامه و فکت‌های ماندگار مشتری (علایق، متراژ، بودجه، آدرس، خرید قبلی و خصوصیات اخلاقی). باید فکت‌های قبلی موجود در کانتکست را حفظ کرده و فکت‌های مهم جدید این تماس را با آن ادغام کنی.",
              required: true
            },
            {
              name: "last_interaction",
              type: "string",
              description: "خلاصه بسیار کوتاه و مفید از نتیجه و موضوعات مطرح‌شده در همین تماس جاری",
              required: true
            },
            {
              name: "next_step",
              type: "string",
              description: "اقدام بعدی توافق‌شده که در آینده باید انجام شود",
              required: false
            }
          ],
          preset_parameters: null,
          timeout_ms: 5000,
          customMessage: null,
          customMessageType: "text",
          customMessageRecordingId: null,
          body_template: null
        }
      };

      const escapedMemoryDefJson = JSON.stringify(updateMemoryDef).replace(/'/g, "''");
      const updateMemorySql = `
        INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
        VALUES ('${updateMemoryUuid}', 2, '${dynamicUpdateMemoryTool}', 'بروزرسانی شناسنامه و حافظه بلندمدت مشتری در CRM', 'http_api', 'globe', '#3B82F6', 'active', '${escapedMemoryDefJson}', 2, NOW(), NOW())
        ON CONFLICT (tool_uuid) DO UPDATE
        SET name = '${dynamicUpdateMemoryTool}', definition = '${escapedMemoryDefJson}', updated_at = NOW();
      `;
      runDograhQuery(updateMemorySql);
      startCallNodeData.tool_uuids.push(updateMemoryUuid);
      globalNodeData.tool_uuids.push(updateMemoryUuid);

      // ۳. پرامپت هوشمند حافظه دولایه
      compiledPrompt += `\n\n[دستورالعمل سیستم ثبت اطلاعات و حافظه هوشمند - الزامی و حیاتی]:
- نام مشتری در متغیر {{caller_name}} است.
- شناسنامه و فکت‌های ماندگار مشتری از قبل: {{permanent_profile}}
- خلاصه آخرین گفتگو: {{last_interaction}}
- رفتار با مشتری: اگر مشتری سابقه دارد ({{is_known}} برابر با 'true')، لحن خود را کاملاً صمیمی کن و طوری صحبت کن که بداند او و سوابقش را می‌شناسی. نام او را مجدداً نپرس.
- اگر تماس از وب است، بیخیال پرسیدن نام و اجرای ابزار ${dynamicSaveContactTool} شو.
- اگر تماس تلفنی است و شماره جدید است ({{is_known}} برابر با 'false')، در اولین فرصت محترمانه نامش را بپرس و با ابزار ${dynamicSaveContactTool} ثبت کن.

- [دستورالعمل حیاتی بروزرسانی حافظه پایدار در انتهای تماس]:
در انتهای مکالمه، هنگامی که سوالات مشتری پاسخ داده شد و گفتگو رو به اتمام است (دقیقاً قبل از خداحافظی نهایی)، بدون اینکه این عمل را با صدای بلند اعلام کنی، ابزار ${dynamicUpdateMemoryTool} را فراخوانی کن:
۱. در پارامتر permanent_profile: اطلاعات قبلی موجود در {{permanent_profile}} را به عنوان پایه حفظ کن و اگر در این مکالمه نکته ثابت و مهم جدیدی درباره مشتری فهمیدی (مانند علایق خاص، متراژ منزل، بودجه، سبک مورد علاقه، خریدها یا شرایط خاص)، آن را با متن قبلی ادغام و ویرایش کن تا در تماس‌های بعدی هرگز پاک نشود. حجم این فیلد نباید از ۱۰۰ کلمه بیشتر شود.
۲. در پارامتر last_interaction: خلاصه کوتاه (حداکثر ۲۰ کلمه) از نتیجه همین تماس جاری بنویس.
۳. در پارامتر next_step: اقدام بعدی توافق‌شده را بنویس.
این ابزار باید قبل از قطع تماس حتماً در پس‌زمینه اجرا شود.`;
      
      console.log(`🔗 [CRM & TWO-TIER MEMORY INJECT] ابزارهای ثبت مخاطب و حافظه دائمی در دگراه ثبت شدند.`);
    }

    // ب) بررسی اتصال ووکامرس (پشتیبانی هم از لایسنس و هم از پلاگین فعال)
    const isWooActive = 
      assistant.plugins.some(p => p.pluginSlug === 'woocommerce' && p.isActive) ||
      assistant.addons.some(a => a.addonSlug === 'woocommerce' && a.status === 'ACTIVE');

    if (isWooActive) {
      const checkProductUuid = generateDeterministicUUID(`check_product-${dograhAgentId}`);
      const dynamicToolName = `check_product_${dograhAgentId}`;

      const toolDefinition = {
        schema_version: 1,
        type: "http_api",
        config: {
          method: "POST",
          url: `https://panel.emait.ir/api/v1/integrations/execute-tool/${dograhAgentId}`,
          headers: null,
          credential_uuid: null,
          parameters: [
            {
              name: "product_name",
              type: "string",
              description: "نام محصول یا کلمه کلیدی استعلام محصول توسط مشتری",
              required: true
            }
          ],
          preset_parameters: null,
          timeout_ms: 5000,
          customMessage: "بله، اندکی صبر کنید تا استعلام بگیرم",
          customMessageType: "text",
          customMessageRecordingId: null,
          body_template: null
        }
      };

      const escapedDefJson = JSON.stringify(toolDefinition).replace(/'/g, "''");
      const sql = `
        INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
        VALUES ('${checkProductUuid}', 2, '${dynamicToolName}', 'استعلام فروشگاه', 'http_api', 'globe', '#3B82F6', 'active', '${escapedDefJson}', 2, NOW(), NOW())
        ON CONFLICT (tool_uuid) DO UPDATE
        SET name = '${dynamicToolName}', definition = '${escapedDefJson}', updated_at = NOW();
      `;
      runDograhQuery(sql);

      startCallNodeData.tool_uuids.push(checkProductUuid);
      globalNodeData.tool_uuids.push(checkProductUuid);
      compiledPrompt += `\n\n[دستورالعمل سیستم فروشگاه ووکامرس - اولویت حیاتی]: به محض اینکه مشتری درباره قیمت، موجودی، رنگ، کد یا مشخصات هر آلبوم یا کاغذ دیواری سوال کرد، بدون حتی ۱ ثانیه معطلی و بدون حدس زدن قیمت، فوراً ابزار صوتی ${dynamicToolName} را با پارامتر product_name فراخوانی کن تا قیمت واقعی را از سایت استعلام بگیری. تو مجاز نیستی بدون ابزار قیمت بدهی.`;
      console.log(`🔗 [WOO INJECT] ابزار ${dynamicToolName} در دیتابیس دگراه ثبت و تیک آن روشن شد.`);
    }

    // ج) بررسی لایسنس افزونه سیستم رزرو نوبت
    const bookingAddon = assistant.addons.find(
      a => a.addonSlug === 'booking' && a.status === 'ACTIVE'
    );
    if (bookingAddon) {
      const checkSlotsUuid = generateDeterministicUUID(`check_slots-${dograhAgentId}`);
      const dynamicCheckSlotsTool = `check_slots_${dograhAgentId}`;

      const bookApptUuid = generateDeterministicUUID(`book_appointment-${dograhAgentId}`);
      const dynamicBookTool = `book_appointment_${dograhAgentId}`;

      const checkSlotsDef = {
        schema_version: 1,
        type: "http_api",
        config: {
          method: "POST",
          url: `https://panel.emait.ir/api/v1/integrations/execute-tool/${dograhAgentId}`,
          headers: null,
          credential_uuid: null,
          parameters: [
            {
              name: "date",
              type: "string",
              description: "تاریخ نوبت به شمسی (مثال: 1405/06/12)",
              required: true
            }
          ],
          preset_parameters: null,
          timeout_ms: 5000,
          customMessage: "یک لحظه اجازه بدید تقویم و ساعت‌های خالی را چک کنم",
          customMessageType: "text",
          customMessageRecordingId: null,
          body_template: null
        }
      };
      const checkSlotsSql = `
        INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
        VALUES ('${checkSlotsUuid}', 2, '${dynamicCheckSlotsTool}', 'بررسی ساعت‌های خالی تقویم', 'http_api', 'globe', '#3B82F6', 'active', '${JSON.stringify(checkSlotsDef).replace(/'/g, "''")}', 2, NOW(), NOW())
        ON CONFLICT (tool_uuid) DO UPDATE
        SET name = '${dynamicCheckSlotsTool}', definition = '${JSON.stringify(checkSlotsDef).replace(/'/g, "''")}', updated_at = NOW();
      `;
      runDograhQuery(checkSlotsSql);
      startCallNodeData.tool_uuids.push(checkSlotsUuid);
      globalNodeData.tool_uuids.push(checkSlotsUuid);

      const bookApptDef = {
        schema_version: 1,
        type: "http_api",
        config: {
          method: "POST",
          url: `https://panel.emait.ir/api/v1/integrations/execute-tool/${dograhAgentId}?phone={{caller_number}}`,
          headers: null,
          credential_uuid: null,
          parameters: [
            {
              name: "date",
              type: "string",
              description: "تاریخ نوبت به شمسی",
              required: true
            },
            {
              name: "time",
              type: "string",
              description: "ساعت نوبت تایید شده",
              required: true
            },
            {
              name: "name",
              type: "string",
              description: "نام مشتری",
              required: false
            },
            {
              name: "phone",
              type: "string",
              description: "شماره همراه مشتری (در صورت تماس از وب)",
              required: false
            }
          ],
          preset_parameters: null,
          timeout_ms: 5000,
          customMessage: null,
          customMessageType: "text",
          customMessageRecordingId: null,
          body_template: null
        }
      };
      const bookApptSql = `
        INSERT INTO tools (tool_uuid, organization_id, name, description, category, icon, icon_color, status, definition, created_by, created_at, updated_at)
        VALUES ('${bookApptUuid}', 2, '${dynamicBookTool}', 'ثبت قطعی نوبت در تقویم', 'http_api', 'globe', '#3B82F6', 'active', '${JSON.stringify(bookApptDef).replace(/'/g, "''")}', 2, NOW(), NOW())
        ON CONFLICT (tool_uuid) DO UPDATE
        SET name = '${dynamicBookTool}', definition = '${JSON.stringify(bookApptDef).replace(/'/g, "''")}', updated_at = NOW();
      `;
      runDograhQuery(bookApptSql);
      startCallNodeData.tool_uuids.push(bookApptUuid);
      globalNodeData.tool_uuids.push(bookApptUuid);

      compiledPrompt += `\n\n[دستورالعمل سیستم تقویم و رزرواسیون صوتی - الزامی و اکیداً شمسی]:
- زمان دقیق جاری: امروز {{today_weekday}} {{today_day_num}} {{today_month_name}} سال {{today_year}} (تاریخ عددی شمسی: {{today_date}}) و ساعت فعلی {{current_time}} است.
- هرگز از خودت ساعت خالی پیشنهاد نده!
- فرآیند دقیق نوبت‌دهی:
  ۱. وقتی مشتری روزی را خواست (مثلاً فردا یا شنبه)، تاریخ عددی شمسی آن را محاسبه کن (مثال: "{{today_year}}/06/12").
  ۲. فوراً ابزار ${dynamicCheckSlotsTool} را با پارامتر date اجرا کن تا ساعت‌های خالیِ واقعی تقویم را از سیستم بگیری.
  ۳. ساعت‌های خالی مجاز را به مشتری اعلام کن تا یکی را انتخاب کند.
  ۴. قبل از ثبت نهایی:
     * اگر تماس از وب است، مطمئن شو نام و شماره همراه مشتری را گرفته‌ای.
     * اگر تماس تلفنی واقعی است، شماره همراه را داری و نیازی به سوال اضافه نیست.
  ۵. پس از تایید ساعت توسط مشتری، ابزار ${dynamicBookTool} را با تاریخ، ساعت، نام و شماره تلفن اجرا کن تا ثبت قطعی شود.`;
    }

    startCallNodeData.prompt = compiledPrompt;
    globalNodeData.prompt = compiledPrompt;

    await axios.put(
      `${ENV.DOGRAH_API_URL}/api/v1/workflow/${dograhAgentId}`,
      workflowPayload,
      headers
    );

    await axios.post(
      `${ENV.DOGRAH_API_URL}/api/v1/workflow/${dograhAgentId}/publish`,
      {},
      headers
    ).catch(() => {});

    console.log(`🚀 [DOGRAH COMPILER SUCCESS] دستیار صوتی ${assistant.name} با معماری حافظه دولایه و ابزارهای فعال منتشر گردید.`);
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
          { headers: { 'X-API-Key': ENV.DOGRAH_API_KEY, 'Content-Type': 'application/json' } }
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