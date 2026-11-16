// integrations/src/core/handlers/session-phone.helper.ts
import { Request } from 'express';
import {
  redis,
  normalizePhoneNumber,
  isValidContactPhone,
  extractPhoneFromPayload,
} from '../telephony.helper';

export function parseRequestBody(rawBody: any): any {
  if (typeof rawBody !== 'string') return rawBody || {};
  try {
    return JSON.parse(rawBody);
  } catch {
    return {};
  }
}

export function extractCallId(req: Request, body: any): string | undefined {
  const candidate =
    body?.call_id ||
    body?.workflow_run_id ||
    body?.call_inbound?.call_id ||
    body?.call?.id ||
    (req.query.call_id as string) ||
    (req.headers['x-call-id'] as string);
  if (!candidate || String(candidate).trim() === '' || String(candidate) === 'undefined') {
    return undefined;
  }
  return String(candidate).trim();
}

export async function bindPhoneToCallInRedis(callId: string | undefined, phone: string) {
  if (!callId || !isValidContactPhone(phone)) return;
  try {
    await redis.setex(`active_call:session_phone:${callId}`, 3600, normalizePhoneNumber(phone));
  } catch {}
}

export async function getPhoneFromCallInRedis(callId?: string): Promise<string> {
  if (!callId) return '';
  try {
    const p = await redis.get(`active_call:session_phone:${callId}`);
    return p && isValidContactPhone(p) ? p : '';
  } catch {
    return '';
  }
}

export async function resolveTargetPhone(
  req: Request,
  body: any,
  args: any,
  callId?: string
): Promise<string> {
  const argPhoneCandidate =
    args?.phone_number || args?.phoneNumber || args?.phone || args?.customer_phone;
  if (isValidContactPhone(argPhoneCandidate)) {
    const normalized = normalizePhoneNumber(argPhoneCandidate);
    await bindPhoneToCallInRedis(callId, normalized);
    return normalized;
  }

  const urlOrHeaderPhone =
    (req.query.phone as string) ||
    body?.call_inbound?.from_number ||
    body?.caller_number ||
    body?.from_number ||
    '';
  if (isValidContactPhone(urlOrHeaderPhone)) {
    const normalized = normalizePhoneNumber(urlOrHeaderPhone);
    await bindPhoneToCallInRedis(callId, normalized);
    return normalized;
  }

  const extracted = extractPhoneFromPayload(body);
  if (isValidContactPhone(extracted)) {
    await bindPhoneToCallInRedis(callId, extracted);
    return extracted;
  }

  return getPhoneFromCallInRedis(callId);
}