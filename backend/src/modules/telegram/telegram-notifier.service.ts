// backend/src/modules/telegram/telegram-notifier.service.ts
import axios from 'axios';
import { prisma } from '../../utils/prisma';
import { ENV } from '../../config/env';

const RECENT_CALL_WINDOW_MS = 60 * 60 * 1000;
const RECORDING_WAIT_GRACE_MS = 2 * 60 * 1000;

function extractWavDurationSec(buf: Buffer): number {
  try {
    if (buf.length < 44) return 0;
    if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
      return 0;
    }
    let pos = 12;
    let byteRate = 0;
    let dataSize = 0;

    while (pos + 8 <= buf.length) {
      const chunkId = buf.toString('ascii', pos, pos + 4);
      const chunkSize = buf.readUInt32LE(pos + 4);

      if (chunkId === 'fmt ' && pos + 8 + 12 <= buf.length) {
        byteRate = buf.readUInt32LE(pos + 8 + 8);
      } else if (chunkId === 'data') {
        const remainingBytes = buf.length - (pos + 8);
        dataSize = chunkSize > 0 && chunkSize <= remainingBytes ? chunkSize : remainingBytes;
        break;
      }

      pos += 8 + chunkSize + (chunkSize % 2);
    }

    if (byteRate > 0 && dataSize > 0) {
      return Math.max(1, Math.round(dataSize / byteRate));
    }
  } catch {}
  return 0;
}

export class TelegramNotifierService {
  async notifyCallIfEligible(callLogId: string) {
    if (!ENV.TELEGRAM_USER_BOT_TOKEN) return;

    const callLog = await prisma.callLog.findUnique({
      where: { id: callLogId },
    });
    if (!callLog || callLog.telegramSentAt) return;
    if (!callLog.agentId) return;

    const callAgeMs = Date.now() - new Date(callLog.startedAt).getTime();
    if (callAgeMs > RECENT_CALL_WINDOW_MS) {
      return;
    }

    const assistant = await prisma.assistant.findFirst({
      where: {
        OR: [{ id: callLog.agentId }, { dograhAgentId: callLog.agentId }],
      },
      include: {
        user: {
          select: {
            id: true,
            isActive: true,
            telegramChatId: true,
            telegramEnabled: true,
          },
        },
        addons: {
          where: { addonSlug: 'telegram', status: 'ACTIVE' },
        },
      },
    });

    if (!assistant || !assistant.user?.isActive) return;
    if (!assistant.user.telegramChatId || !assistant.user.telegramEnabled) return;

    const now = new Date();
    const hasActiveTelegramAddon = assistant.addons.some(
      a => !a.expiresAt || a.expiresAt >= now
    );
    if (!hasActiveTelegramAddon) return;

    const refTime = callLog.endedAt || callLog.startedAt;
    const sinceEndMs = Date.now() - new Date(refTime).getTime();

    if (!callLog.recordingUrl) {
      if (sinceEndMs > RECORDING_WAIT_GRACE_MS) {
        await prisma.callLog.updateMany({
          where: { id: callLog.id, telegramSentAt: null },
          data: { telegramSentAt: new Date() },
        });
      }
      return;
    }

    const relPath = callLog.recordingUrl
      .replace(/^\/api\/v1\/telephony\/recordings\//, '')
      .replace(/^\/+/, '');
    const localMinioUrl = `http://127.0.0.1:9000/voice-audio/recordings/${relPath}`;

    let audioBuffer: Buffer | null = null;
    let contentType = 'audio/wav';
    try {
      const audioRes = await axios.get(localMinioUrl, {
        responseType: 'arraybuffer',
        timeout: 20000,
      });
      audioBuffer = Buffer.from(audioRes.data);
      if (audioRes.headers['content-type']) {
        contentType = String(audioRes.headers['content-type']);
      }
    } catch (err: any) {
      if (sinceEndMs <= RECORDING_WAIT_GRACE_MS) {
        return;
      }
      console.warn(`⚠️ [TG AUDIO FETCH WARN] call=${callLog.id}:`, err.message);
      await prisma.callLog.updateMany({
        where: { id: callLog.id, telegramSentAt: null },
        data: { telegramSentAt: new Date() },
      });
      return;
    }

    if (!audioBuffer || audioBuffer.length === 0) return;

    const claimed = await prisma.callLog.updateMany({
      where: { id: callLog.id, telegramSentAt: null },
      data: { telegramSentAt: new Date() },
    });
    if (claimed.count === 0) return;

    const wavDuration = extractWavDurationSec(audioBuffer);
    const durationSec =
      wavDuration > 0 ? wavDuration : Math.max(0, Math.round(callLog.durationSec || 0));

    const callerPhone = callLog.callerNumber || 'ناشناس';
    const ext = contentType.includes('mpeg') || relPath.endsWith('.mp3') ? 'mp3' : 'wav';
    const filename = `call_${callerPhone.replace(/[^a-zA-Z0-9_-]/g, '') || 'audio'}.${ext}`;

    const FormDataCtor = (globalThis as any).FormData;
    const BlobCtor = (globalThis as any).Blob;

    const form = new FormDataCtor();
    form.append('chat_id', assistant.user.telegramChatId);
    form.append('title', `مکالمه ${assistant.name}`);
    form.append('performer', callerPhone);
    if (durationSec > 0) {
      form.append('duration', String(durationSec));
    }
    form.append('caption', `🤖 دستیار: ${assistant.name}\n📞 شماره: ${callerPhone}`);
    form.append('audio', new BlobCtor([audioBuffer], { type: contentType }), filename);

    try {
      const tgRes = await (globalThis as any).fetch(
        `https://api.telegram.org/bot${ENV.TELEGRAM_USER_BOT_TOKEN}/sendAudio`,
        { method: 'POST', body: form }
      );
      if (!tgRes.ok) {
        const errBody = await tgRes.text().catch(() => '');
        console.error('❌ [TG SEND AUDIO ERROR]:', tgRes.status, errBody);
      } else {
        console.log(
          `📤 [TG CALL AUDIO SENT] دستیار: ${assistant.name} | شماره: ${callerPhone} | مدت: ${durationSec}s`
        );
      }
    } catch (err: any) {
      console.error('❌ [TG SEND AUDIO EXCEPTION]:', err.message);
    }
  }
}

export const telegramNotifier = new TelegramNotifierService();