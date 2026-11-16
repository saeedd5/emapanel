// integrations/src/core/handlers/lookup.handler.ts
import { Request, Response } from 'express';
import { ContactsService } from '../../contacts/contacts.service';
import {
  normalizePhoneNumber,
  isValidContactPhone,
  extractPhoneFromPayload,
  getTehranDateTime,
  setActiveCallInRedis,
  resolveAssistantIdStrictly,
} from '../telephony.helper';
import { assertActiveAssistant } from '../webhook-security.middleware';
import { parseRequestBody, extractCallId, bindPhoneToCallInRedis } from './session-phone.helper';

const contactsService = new ContactsService();

export async function lookupHandler(req: Request, res: Response) {
  try {
    const body = parseRequestBody(req.body);

    const candidateRaw =
      body?.call_inbound?.from_number ||
      body?.caller_number ||
      body?.from_number ||
      (req.query.phone as string) ||
      '';

    const cleanPhone = isValidContactPhone(candidateRaw)
      ? normalizePhoneNumber(candidateRaw)
      : extractPhoneFromPayload(body);

    const callId = extractCallId(req, body);

    const assistantId = await resolveAssistantIdStrictly(req, cleanPhone);
    if (!assistantId) {
      console.error('❌ [STRICT ERROR] رد درخواست تماس: شناسه دستیار صوتی یافت نشد.');
      return res.status(400).json({
        status: 'error',
        message: 'شناسه دستیار مشخص نیست و نمی‌توان تماس را به هوش مصنوعی متصل کرد.',
      });
    }

    const isAstActive = await assertActiveAssistant(assistantId);
    if (!isAstActive) {
      return res.status(403).json({
        status: 'error',
        message: 'دستیار غیرفعال یا تایید نشده است.',
      });
    }

    await setActiveCallInRedis(cleanPhone, assistantId, callId);
    if (cleanPhone && callId) {
      await bindPhoneToCallInRedis(callId, cleanPhone);
    }

    const result = await contactsService.lookupContact(assistantId, cleanPhone, callId);
    const tehranTime = getTehranDateTime();

    const contextData = {
      caller_name: result.caller_name || '',
      business_name: result.business_name || '',
      customer_address: result.customer_address || '',
      is_known: result.is_known ? 'true' : 'false',
      is_owner: result.is_owner ? 'true' : 'false',
      owner_name: result.owner_name || '',
      phone_number: result.phone_number || '',
      assistant_id: assistantId,
      caller_phone: cleanPhone || '',
      today_date: tehranTime.today_date,
      today_weekday: tehranTime.today_weekday,
      today_month_name: tehranTime.today_month_name,
      today_day_num: tehranTime.today_day_num,
      today_year: tehranTime.today_year,
      today_date_text: tehranTime.today_date_text,
      current_time: tehranTime.current_time,
      current_time_text: tehranTime.current_time_text,
      total_calls: String(result.total_calls || 1),
      permanent_profile: result.permanent_profile,
      last_interaction: result.last_interaction,
    };

    console.log(
      `📤 [PRE-CALL OK] دستیار: ${assistantId} | شماره: ${cleanPhone || 'وب‌چت'} | کاربر: ${
        result.caller_name || 'ناشناس'
      }`
    );

    return res.status(200).json({
      initial_context: contextData,
      dynamic_variables: contextData,
      ...contextData,
    });
  } catch (error: any) {
    console.error('❌ [LOOKUP EXCEPTION]:', error.message);
    return res.status(200).json({ initial_context: {}, dynamic_variables: {} });
  }
}