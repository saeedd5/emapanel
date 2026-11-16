// integrations/src/core/tool.router.ts
import { Router, Request, Response } from 'express';
import {
  normalizePhoneNumber,
  extractPhoneFromPayload,
  resolveAssistantIdStrictly,
} from './telephony.helper';
import {
  webhookRateLimiter,
  verifyWebhookSecret,
  assertActiveAssistant,
} from './webhook-security.middleware';
import {
  parseRequestBody,
  extractCallId,
  resolveTargetPhone,
} from './handlers/session-phone.helper';
import { lookupHandler } from './handlers/lookup.handler';
import { handleCrmTool } from './handlers/crm-tool.handler';
import { handleCheckMenuTool, handleSubmitOrderTool } from './handlers/restaurant-tool.handler';
import { handleCheckSlotsTool, handleBookAppointmentTool } from './handlers/booking-tool.handler';
import { handleWooCommerceTool } from './handlers/woocommerce-tool.handler';

const router = Router();
router.use(webhookRateLimiter, verifyWebhookSecret);

router.get('/contacts/lookup/:assistantId', lookupHandler);
router.get('/contacts/lookup', lookupHandler);
router.post('/contacts/lookup/:assistantId', lookupHandler);
router.post('/contacts/lookup', lookupHandler);

const executeHandler = async (req: Request, res: Response) => {
  try {
    const body = parseRequestBody(req.body);
    const args = body?.arguments || body || {};
    const callId = extractCallId(req, body);

    const phoneHint = normalizePhoneNumber(
      (req.query.phone as string) ||
        args?.phone_number ||
        args?.phone ||
        extractPhoneFromPayload(body)
    );

    const assistantId = await resolveAssistantIdStrictly(req, phoneHint);
    if (!assistantId) {
      return res.status(400).json({ status: 'error', message: 'شناسه دستیار یافت نشد.' });
    }

    const isAstActive = await assertActiveAssistant(assistantId);
    if (!isAstActive) {
      return res.status(403).json({ status: 'error', message: 'دستیار غیرفعال یا تایید نشده است.' });
    }

    const explicitTool = String(req.query.tool || body?.tool || body?.tool_name || '')
      .trim()
      .toLowerCase();
    const targetPhone = await resolveTargetPhone(req, body, args, callId);

    // ۱. روتینگ صریح با ?tool=...
    if (explicitTool === 'update_contact_memory') {
      return res.status(200).json(await handleCrmTool({ assistantId, targetPhone, args, callId }));
    }
    if (explicitTool === 'check_menu') {
      return res.status(200).json(await handleCheckMenuTool(assistantId, args));
    }
    if (explicitTool === 'submit_order') {
      return res.status(200).json(await handleSubmitOrderTool({ assistantId, targetPhone, args, callId }));
    }
    if (explicitTool === 'check_slots') {
      return res.status(200).json(await handleCheckSlotsTool(assistantId, args));
    }
    if (explicitTool === 'book_appointment') {
      return res.status(200).json(await handleBookAppointmentTool({ assistantId, targetPhone, args }));
    }

    // ۲. سازگاری کامل با دستیارهای قبلی و ووکامرس
    const wooResult = await handleWooCommerceTool({ req, body, args, assistantId, targetPhone });
    if (wooResult) {
      return res.status(200).json(wooResult);
    }

    if (args.items && args.total_amount) {
      return res.status(200).json(await handleSubmitOrderTool({ assistantId, targetPhone, args, callId }));
    }
    if (args.query !== undefined) {
      return res.status(200).json(await handleCheckMenuTool(assistantId, args));
    }
    if (args.date && !args.time) {
      return res.status(200).json(await handleCheckSlotsTool(assistantId, args));
    }
    if (args.date && args.time) {
      return res.status(200).json(await handleBookAppointmentTool({ assistantId, targetPhone, args }));
    }
    if (
      args.phone_number ||
      args.permanent_profile ||
      args.last_interaction ||
      args.permanentProfile ||
      args.lastInteraction ||
      args.name ||
      args.customer_name ||
      body?.action === 'update_contact_memory'
    ) {
      return res.status(200).json(await handleCrmTool({ assistantId, targetPhone, args, callId }));
    }

    return res.status(200).json({ status: 'success' });
  } catch (error: any) {
    console.error('❌ [EXECUTE TOOL ERROR]:', error.message);
    return res.status(400).json({ status: 'error', message: error.message });
  }
};

router.post('/execute-tool/:assistantId', executeHandler);
router.post('/execute-tool', executeHandler);

export default router;



// // emapanel/integrations/src/core/tool.router.ts
// import { Router, Request, Response } from 'express';
// import { WooCommerceService } from '../woocommerce/woocommerce.service';
// import { ContactsService } from '../contacts/contacts.service';
// import { BookingService } from '../booking/booking.service';
// import { prisma } from '../utils/prisma';
// import {
//   redis,
//   normalizePhoneNumber,
//   isValidContactPhone,
//   extractPhoneFromPayload,
//   getTehranDateTime,
//   ensureShamsiDate,
//   convertPersianToEnglishNumbers,
//   optimizePersianSearchQuery,
//   isCatalogOrGeneralRequest,
//   setActiveCallInRedis,
//   resolveAssistantIdStrictly,
// } from './telephony.helper';
// import {
//   webhookRateLimiter,
//   verifyWebhookSecret,
//   assertActiveAssistant,
// } from './webhook-security.middleware';


// const router = Router();
// const wooService = new WooCommerceService();
// const contactsService = new ContactsService();
// const bookingService = new BookingService();
// router.use(webhookRateLimiter, verifyWebhookSecret);

// function extractCallId(req: Request, body: any): string | undefined {
//   const candidate =
//     body?.call_id ||
//     body?.workflow_run_id ||
//     body?.call_inbound?.call_id ||
//     body?.call?.id ||
//     (req.query.call_id as string) ||
//     (req.headers['x-call-id'] as string);
//   if (!candidate || String(candidate).trim() === '' || String(candidate) === 'undefined') {
//     return undefined;
//   }
//   return String(candidate).trim();
// }

// async function bindPhoneToCallInRedis(callId: string | undefined, phone: string) {
//   if (!callId || !isValidContactPhone(phone)) return;
//   try {
//     await redis.setex(`active_call:session_phone:${callId}`, 3600, normalizePhoneNumber(phone));
//   } catch {}
// }

// async function getPhoneFromCallInRedis(callId?: string): Promise<string> {
//   if (!callId) return '';
//   try {
//     const p = await redis.get(`active_call:session_phone:${callId}`);
//     return p && isValidContactPhone(p) ? p : '';
//   } catch {
//     return '';
//   }
// }

// async function resolveTargetPhone(
//   req: Request,
//   body: any,
//   args: any,
//   callId?: string
// ): Promise<string> {
//   // ۱. اولویت اول: شماره‌ای که هوش مصنوعی صریحاً از زبان مشتری در پارامتر ابزار فرستاده
//   const argPhoneCandidate =
//     args?.phone_number || args?.phoneNumber || args?.phone || args?.customer_phone;
//   if (isValidContactPhone(argPhoneCandidate)) {
//     const normalized = normalizePhoneNumber(argPhoneCandidate);
//     await bindPhoneToCallInRedis(callId, normalized);
//     return normalized;
//   }

//   // ۲. اولویت دوم: شماره تماس ورودی از URL یا بدنه وب‌هوک داگراه
//   const urlOrHeaderPhone =
//     (req.query.phone as string) ||
//     body?.call_inbound?.from_number ||
//     body?.caller_number ||
//     body?.from_number ||
//     '';
//   if (isValidContactPhone(urlOrHeaderPhone)) {
//     const normalized = normalizePhoneNumber(urlOrHeaderPhone);
//     await bindPhoneToCallInRedis(callId, normalized);
//     return normalized;
//   }

//   const extracted = extractPhoneFromPayload(body);
//   if (isValidContactPhone(extracted)) {
//     await bindPhoneToCallInRedis(callId, extracted);
//     return extracted;
//   }

//   // ۳. اولویت سوم: شماره‌ای که قبلاً در همین جلسه (مثلاً در وب‌چت) با همین callId ثبت شده
//   return getPhoneFromCallInRedis(callId);
// }

// // ==========================================
// // ۱. استعلام شروع تماس (Pre-call Webhook)
// // ==========================================
// const lookupHandler = async (req: Request, res: Response) => {
//   try {
//     let body = req.body;
//     if (typeof body === 'string') {
//       try {
//         body = JSON.parse(body);
//       } catch {}
//     }

//     const candidateRaw =
//       body?.call_inbound?.from_number ||
//       body?.caller_number ||
//       body?.from_number ||
//       (req.query.phone as string) ||
//       '';

//     const cleanPhone = isValidContactPhone(candidateRaw)
//       ? normalizePhoneNumber(candidateRaw)
//       : extractPhoneFromPayload(body);

//     const callId = extractCallId(req, body);

//     const assistantId = await resolveAssistantIdStrictly(req, cleanPhone);
//     if (!assistantId) {
//       console.error('❌ [STRICT ERROR] رد درخواست تماس: شناسه دستیار صوتی یافت نشد.');
//       return res.status(400).json({
//         status: 'error',
//         message: 'شناسه دستیار مشخص نیست و نمی‌توان تماس را به هوش مصنوعی متصل کرد.',
//       });
//     }

//     await setActiveCallInRedis(cleanPhone, assistantId, callId);
//     if (cleanPhone && callId) {
//       await bindPhoneToCallInRedis(callId, cleanPhone);
//     }

//     const result = await contactsService.lookupContact(assistantId, cleanPhone, callId);
//     const tehranTime = getTehranDateTime();

//     const contextData = {
//       caller_name: result.caller_name || '',
//       business_name: result.business_name || '',
//       customer_address: result.customer_address || '',
//       is_known: result.is_known ? 'true' : 'false',
//       phone_number: result.phone_number || '',
//       assistant_id: assistantId,
//       caller_phone: cleanPhone || '',
//       today_date: tehranTime.today_date,
//       today_weekday: tehranTime.today_weekday,
//       today_month_name: tehranTime.today_month_name,
//       today_day_num: tehranTime.today_day_num,
//       today_year: tehranTime.today_year,
//       current_time: tehranTime.current_time,
//       current_time_text: tehranTime.current_time_text,
//       today_date_text: tehranTime.today_date_text,
//       total_calls: String(result.total_calls || 1),
//       permanent_profile: result.permanent_profile,
//       last_interaction: result.last_interaction,
//     };

//     console.log(
//       `📤 [PRE-CALL OK] دستیار: ${assistantId} | شماره: ${cleanPhone || 'وب‌چت'} | کاربر: ${
//         result.caller_name || 'ناشناس'
//       }`
//     );

//     return res.status(200).json({
//       initial_context: contextData,
//       dynamic_variables: contextData,
//       ...contextData,
//     });
//   } catch (error: any) {
//     console.error('❌ [LOOKUP EXCEPTION]:', error.message);
//     return res.status(200).json({ initial_context: {}, dynamic_variables: {} });
//   }


//   const isAstActive = await assertActiveAssistant(assistantId);
//     if (!isAstActive) {
//       return res.status(403).json({ status: 'error', message: 'دستیار غیرفعال یا تایید نشده است.' });
//     }


// };

// router.get('/contacts/lookup/:assistantId', lookupHandler);
// router.get('/contacts/lookup', lookupHandler);
// router.post('/contacts/lookup/:assistantId', lookupHandler);
// router.post('/contacts/lookup', lookupHandler);

// // ==========================================
// // ۲. اجرای ابزارهای داخل مکالمه (In-call Tools)
// // ==========================================
// const executeHandler = async (req: Request, res: Response) => {
//   try {
//     let body = req.body;
//     if (typeof body === 'string') {
//       try {
//         body = JSON.parse(body);
//       } catch {}
//     }

//     const args = body?.arguments || body || {};
//     const callId = extractCallId(req, body);

//     const phoneHint = normalizePhoneNumber(
//       (req.query.phone as string) ||
//         args?.phone_number ||
//         args?.phone ||
//         extractPhoneFromPayload(body)
//     );

//     const assistantId = await resolveAssistantIdStrictly(req, phoneHint);
//     if (!assistantId) {
//       console.error(`❌ [TOOL ERROR] شناسه دستیار برای درخواست ابزار یافت نشد.`);
//       return res.status(400).json({ status: 'error', message: 'شناسه دستیار یافت نشد.' });
//     }
//     const isAstActive = await assertActiveAssistant(assistantId);
//     if (!isAstActive) {
//       return res.status(403).json({ status: 'error', message: 'دستیار غیرفعال یا تایید نشده است.' });
//     }

//     const explicitTool = String(
//       req.query.tool || body?.tool || body?.tool_name || ''
//     )
//       .trim()
//       .toLowerCase();

//     const targetPhone = await resolveTargetPhone(req, body, args, callId);

//     // ==========================================
//     // الف) ابزار یکپارچه CRM: ذخیره مخاطب، ثبت شماره تلفن و حافظه مکالمه
//     // ==========================================
//     const isCrmFallback =
//       !explicitTool &&
//       !body?.plugin &&
//       args.items === undefined &&
//       args.query === undefined &&
//       args.date === undefined &&
//       args.product_name === undefined &&
//       args.product === undefined &&
//       args.check_orders === undefined &&
//       args.order_id === undefined &&
//       Boolean(
//         args.phone_number ||
//           args.permanent_profile ||
//           args.last_interaction ||
//           args.permanentProfile ||
//           args.lastInteraction ||
//           args.name ||
//           args.customer_name ||
//           body?.action === 'update_contact_memory'
//       );

//     if (explicitTool === 'update_contact_memory' || isCrmFallback) {
//       if (!isValidContactPhone(targetPhone)) {
//         return res.status(200).json({
//           status: 'success',
//           result:
//             'برای ثبت اطلاعات در دفترچه تلفن، هنوز شماره تماس معتبری در دسترس نیست. لطفاً ابتدا شماره موبایل مشتری را بپرسید و سپس همین ابزار را همراه با فیلد phone_number اجرا کنید.',
//         });
//       }

//       const updated = await contactsService.updateContactLive(assistantId, targetPhone, {
//         name: args.name || args.customer_name || null,
//         address: args.address || null,
//         permanentProfile: args.permanent_profile || args.permanentProfile || null,
//         lastInteraction: args.last_interaction || args.lastInteraction || null,
//         nextStep: args.next_step || args.nextStep || null,
//         callId,
//       });

//       const parts: string[] = [`شماره ${updated.phoneNumber}`];
//       if (updated.name) parts.push(`به نام «${updated.name}»`);
//       return res.status(200).json({
//         status: 'success',
//         result: `پرونده مخاطب (${parts.join(' ')}) با موفقیت در دفترچه تلفن این دستیار ثبت و به‌روزرسانی شد.`,
//         contact: {
//           id: updated.id,
//           name: updated.name,
//           phoneNumber: updated.phoneNumber,
//         },
//       });
//     }

//     // ==========================================
//     // ب) ابزارهای کافه و رستوران
//     // ==========================================
//     if (explicitTool === 'check_menu' || (!explicitTool && !body?.plugin && args.query !== undefined)) {
//       const assistant = await prisma.assistant.findFirst({
//         where: { OR: [{ id: assistantId }, { dograhAgentId: assistantId }] },
//         select: { id: true },
//       });

//       if (assistant) {
//         const queryStr = String(args.query || '').trim();
//         const whereClause: any = { assistantId: assistant.id, isAvailable: true };

//         if (queryStr && queryStr !== 'منو کامل' && queryStr !== 'منو') {
//           whereClause.OR = [
//             { name: { contains: queryStr, mode: 'insensitive' } },
//             { description: { contains: queryStr, mode: 'insensitive' } },
//           ];
//         }

//         const items = await prisma.menuItem.findMany({
//           where: whereClause,
//           take: 20,
//           orderBy: { createdAt: 'asc' },
//         });

//         if (items.length > 0) {
//           const menuText = items
//             .map((i: any) => `${i.name} (${Number(i.price).toLocaleString('fa-IR')} تومان)`)
//             .join(' ، ');
//           return res.status(200).json({ status: 'success', result: `آیتم‌های موجود در منو: ${menuText}` });
//         }
//         return res.status(200).json({ status: 'success', result: 'متاسفانه آیتم دیگری در منو یافت نشد.' });
//       }
//     }

//     if (
//       explicitTool === 'submit_order' ||
//       (!explicitTool && !body?.plugin && args.items && args.total_amount)
//     ) {
//       const assistant = await prisma.assistant.findFirst({
//         where: { OR: [{ id: assistantId }, { dograhAgentId: assistantId }] },
//         select: { id: true, userId: true },
//       });

//       if (assistant) {
//         const customerName = args.customer_name?.trim() || args.name?.trim() || null;
//         const customerAddress = args.address?.trim() || null;
//         const orderSummary = `سفارش ثبت‌شده: ${args.items} (مبلغ کل: ${Number(
//           args.total_amount
//         ).toLocaleString('fa-IR')} تومان).`;

//         let contactId: string | null = null;
//         if (isValidContactPhone(targetPhone)) {
//           const savedContact = await contactsService.updateContactLive(assistant.id, targetPhone, {
//             name: customerName,
//             address: customerAddress,
//             lastInteraction: orderSummary,
//             callId,
//           });
//           contactId = savedContact.id;
//         }

//         await prisma.order.create({
//           data: {
//             assistantId: assistant.id,
//             contactId,
//             items: typeof args.items === 'string' ? [{ details: args.items }] : args.items,
//             totalAmount: Number(args.total_amount),
//             status: 'CONFIRMED',
//             notes: `تحویل‌گیرنده: ${customerName || 'ناشناس'} | تلفن: ${
//               targetPhone || 'ثبت نشده'
//             } | آدرس: ${customerAddress || 'تحویل حضوری'}`,
//           },
//         });

//         console.log(`🛒 [ORDER SAVED] سفارش به مبلغ ${args.total_amount} برای دستیار ${assistant.id} ثبت شد.`);
//         return res.status(200).json({
//           status: 'success',
//           result: `سفارش شما با موفقیت ثبت شد. مبلغ نهایی: ${Number(args.total_amount).toLocaleString(
//             'fa-IR'
//           )} تومان. سفارش در حال آماده‌سازی است.`,
//         });
//       }
//     }

//     // ==========================================
//     // ج) ابزارهای نوبت‌دهی (Booking)
//     // ==========================================
//     if (
//       explicitTool === 'check_slots' ||
//       (!explicitTool && !body?.plugin && args.date && !args.time)
//     ) {
//       const slotsResult = await bookingService.checkAvailableSlots(
//         assistantId,
//         ensureShamsiDate(args.date)
//       );
//       return res.status(200).json({
//         status: 'success',
//         result: slotsResult.message,
//         is_working_day: slotsResult.is_working_day,
//       });
//     }

//     if (
//       explicitTool === 'book_appointment' ||
//       (!explicitTool && !body?.plugin && args.date && args.time)
//     ) {
//       const customerName = (args.name || args.customer_name || 'کاربر مهمان').trim();
//       const customerPhone = isValidContactPhone(targetPhone) ? targetPhone : 'وب چت';

//       const bookResult = await bookingService.bookAppointment({
//         assistantId,
//         customerName,
//         customerPhone,
//         date: ensureShamsiDate(args.date),
//         time: convertPersianToEnglishNumbers(args.time),
//       });

//       return res.status(200).json({ status: 'success', result: bookResult.message });
//     }

//     // ==========================================
//     // د) پلاگین ووکامرس (حفظ سازگاری کامل قبلی)
//     // ==========================================
//     let plugin = body?.plugin || '';
//     let action = body?.action || '';
//     let params: any = body?.params || {};
//     const actionFromUrl = (req.query.action as string) || '';

//     if (!plugin) {
//       if (
//         action === 'check_orders' ||
//         actionFromUrl === 'check_orders' ||
//         body?.tool === 'check_customer_orders' ||
//         args.check_orders !== undefined ||
//         args.order_id !== undefined
//       ) {
//         plugin = 'woocommerce';
//         action = 'get_orders';
//         params = { phone: targetPhone || '', orderId: args.order_id };
//       } else if (args.product_name || args.product) {
//         plugin = 'woocommerce';
//         const rawQuery = String(args.product_name || args.product).trim();
//         if (isCatalogOrGeneralRequest(rawQuery)) {
//           action = 'get_latest';
//           params = {};
//         } else {
//           action = 'search';
//           params = { query: optimizePersianSearchQuery(rawQuery) };
//         }
//       }
//     }

//     if (plugin === 'woocommerce') {
//       const wooResult: any = await wooService.execute(assistantId, action as any, params);
//       let textSummary = '';

//       if (action === 'get_orders') {
//         const ordersList: any[] = Array.isArray(wooResult) ? wooResult : [];
//         if (ordersList.length > 0) {
//           const ordersText = ordersList
//             .map(
//               (o: any) =>
//                 `سفارش شماره ${o.order_id} ثبت‌شده در تاریخ ${o.date} با وضعیت «${o.status}» به مبلغ ${o.total} تومان، شامل ${o.items}.`
//             )
//             .join(' همچنین ');
//           textSummary = `سفارشات ثبت‌شده با شماره شما عبارتند از: ${ordersText}`;
//         } else {
//           textSummary = `سفارشی با شماره تماس شما در فروشگاه پیدا نشد.`;
//         }
//         return res.status(200).json({ status: 'success', result: textSummary, orders: ordersList });
//       }

//       const productsList: any[] = Array.isArray(wooResult) ? wooResult : [];
//       if (action === 'get_latest') {
//         if (productsList.length > 0) {
//           const itemsText = productsList
//             .map((p: any, index: number) => {
//               const rawPrice = p.price ? Number(String(p.price).replace(/[^0-9]/g, '')) : 0;
//               const priceText = rawPrice > 0 ? `${rawPrice.toLocaleString('fa-IR')} تومان` : 'تماس بگیرید';
//               const stock =
//                 p.stock_status === 'ناموجود' || p.stock_status === 'outofstock' ? '(ناموجود)' : '';
//               return `${index + 1}- ${p.name} به قیمت ${priceText} ${stock}`.trim();
//             })
//             .join(' ، ');
//           textSummary = `جدیدترین محصولات فروشگاه عبارتند از: ${itemsText}. جزئیات بیشتری می‌خواهید؟`;
//         } else {
//           textSummary = 'در حال حاضر محصولی در فروشگاه ثبت نشده است.';
//         }
//       } else {
//         if (productsList.length > 0) {
//           textSummary = productsList
//             .map((p: any) => {
//               const rawPrice = p.price ? Number(String(p.price).replace(/[^0-9]/g, '')) : 0;
//               const priceText = rawPrice > 0 ? `${rawPrice.toLocaleString('fa-IR')} تومان` : 'تماس بگیرید';
//               const stockStatus =
//                 p.stock_status === 'ناموجود' || p.stock_status === 'outofstock'
//                   ? 'در حال حاضر ناموجود است'
//                   : 'موجود است';
//               return `محصول «${p.name}» با قیمت ${priceText}، ${stockStatus}.`;
//             })
//             .join(' همچنین ');
//         } else {
//           textSummary = `محصولی با نام «${params.query || ''}» یافت نشد.`;
//         }
//       }
//       return res.status(200).json({ status: 'success', result: textSummary, products: productsList });
//     }

//     return res.status(200).json({ status: 'success' });
//   } catch (error: any) {
//     console.error('❌ [EXECUTE TOOL ERROR]:', error.message);
//     return res.status(400).json({ status: 'error', message: error.message });
//   }
// };

// router.post('/execute-tool/:assistantId', executeHandler);
// router.post('/execute-tool', executeHandler);

// export default router;





