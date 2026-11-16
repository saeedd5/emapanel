// backend/src/modules/telephony/telephony.service.ts
import axios from 'axios';
import { prisma } from '../../utils/prisma';
import { ENV } from '../../config/env';
import { CallStatus } from '@prisma/client';
import { normalizePhoneNumber, isValidContactPhone } from '../../utils/phone';
import { telegramNotifier } from '../telegram/telegram-notifier.service';

function parseMetadata(raw: any): Record<string, any> {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  return typeof raw === 'object' ? { ...raw } : {};
}

export class TelephonyService {
  private dograhClient = axios.create({
    baseURL: ENV.DOGRAH_API_URL,
    headers: {
      'X-API-Key': ENV.DOGRAH_API_KEY,
    },
    timeout: 10000,
  });

  private parseTxtTranscript(rawText: string): {
    transcript: { role: 'agent' | 'user' | 'system'; message: string }[];
    calculatedDuration: number;
  } {
    if (!rawText || typeof rawText !== 'string') {
      return { transcript: [], calculatedDuration: 0 };
    }

    const lines = rawText.split('\n').map(l => l.trim()).filter(Boolean);
    const messages: { role: 'agent' | 'user' | 'system'; message: string }[] = [];
    const timestamps: number[] = [];

    const lineRegex = /^(?:\[(.*?)\]\s*)?(assistant|agent|bot|user|system)\s*:\s*(.*)$/i;

    for (const line of lines) {
      const match = line.match(lineRegex);

      if (match) {
        const [, timeStr, rawRole, content] = match;

        if (timeStr) {
          const parsedTime = new Date(timeStr).getTime();
          if (!isNaN(parsedTime)) timestamps.push(parsedTime);
        }

        const roleLower = rawRole.toLowerCase();
        let role: 'agent' | 'user' | 'system' = 'system';
        if (['assistant', 'agent', 'bot'].includes(roleLower)) {
          role = 'agent';
        } else if (roleLower === 'user') {
          role = 'user';
        }

        messages.push({ role, message: content.trim() });
      } else {
        if (messages.length > 0) {
          messages[messages.length - 1].message += '\n' + line;
        } else {
          messages.push({ role: 'system', message: line });
        }
      }
    }

    let calculatedDuration = 0;
    if (timestamps.length >= 2) {
      const start = Math.min(...timestamps);
      const end = Math.max(...timestamps);
      calculatedDuration = Math.max(0, Math.round((end - start) / 1000));
    }

    return { transcript: messages, calculatedDuration };
  }

  // 🔒 غیرفعال‌سازی دستیارها روی اتمام شارژ (فقط در صورت فعال بودن ENABLE_MINUTE_QUOTA=true)
  private async lockUserAssistantsOnQuotaRunout(userId: string) {
    if (process.env.ENABLE_MINUTE_QUOTA !== 'true') {
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { assistants: true },
    });

    if (user && user.minutesBalance <= 0) {
      console.log(
        `🚨 [QUOTA RUNOUT] شارژ کاربر به اتمام رسید (${user.minutesBalance} دقیقه). غیرفعال‌سازی دستیارها در دگراه آغاز شد...`
      );
      for (const assistant of user.assistants) {
        if (assistant.dograhAgentId && assistant.status === 'APPROVED') {
          try {
            await this.dograhClient.put(`/api/v1/workflow/${assistant.dograhAgentId}/status`, {
              status: 'archived',
            });
            console.log(
              `🔒 [QUOTA LOCKED] دستیار ${assistant.name} با آیدی دگراه ${assistant.dograhAgentId} به دلیل اتمام شارژ غیرفعال شد.`
            );
          } catch (err: any) {
            console.warn(`Could not unpublish assistant ${assistant.dograhAgentId}:`, err.message);
          }
        }
      }
    }
  }

  private async syncContactFromCallRun(
    assistantId: string,
    userId: string,
    rawCaller: string,
    callId: string,
    callTime: Date
  ) {
    if (!isValidContactPhone(rawCaller)) return;
    const normalizedPhone = normalizePhoneNumber(rawCaller);
    if (!normalizedPhone) return;

    const existing = await prisma.contact.findUnique({
      where: {
        assistantId_phoneNumber: {
          assistantId,
          phoneNumber: normalizedPhone,
        },
      },
    });

    if (!existing) {
      await prisma.contact.create({
        data: {
          userId,
          assistantId,
          phoneNumber: normalizedPhone,
          name: null,
          totalCalls: 1,
          lastCallAt: callTime,
          metadata: {
            memories: {
              [assistantId]: {
                last_call_id: callId,
                updated_at: new Date().toISOString(),
              },
            },
          },
        },
      });
      return;
    }

    const metadata = parseMetadata(existing.metadata);
    const memory = metadata?.memories?.[assistantId] || {};
    const alreadyCountedInLookup = memory.last_call_id === callId;

    if (!alreadyCountedInLookup) {
      if (!metadata.memories || typeof metadata.memories !== 'object') {
        metadata.memories = {};
      }
      metadata.memories[assistantId] = {
        ...memory,
        last_call_id: callId,
        updated_at: new Date().toISOString(),
      };

      await prisma.contact.update({
        where: { id: existing.id },
        data: {
          totalCalls: { increment: 1 },
          lastCallAt: callTime > existing.lastCallAt ? callTime : existing.lastCallAt,
          metadata,
        },
      });
    }
  }

  async syncLogsFromDograh(userId?: string) {
    try {
      const assistants = await prisma.assistant.findMany({
        where: userId ? { userId } : {},
        select: { id: true, name: true, dograhAgentId: true, userId: true },
      });

      let syncedCount = 0;

      for (const assistant of assistants) {
        if (!assistant.dograhAgentId) continue;

        try {
          const response = await this.dograhClient.get(
            `/api/v1/workflow/${assistant.dograhAgentId}/runs`,
            { params: { limit: 50, page: 1, sort_order: 'desc' } }
          );

          const runs = response.data?.runs || [];

          for (const run of runs) {
            const callId = String(run.id || run.workflow_run_id);
            const rawCaller =
              run.initial_context?.caller_number ||
              run.initial_context?.phone_number ||
              run.caller_phone ||
              'وب چت';
            const cleanCaller = isValidContactPhone(rawCaller)
              ? normalizePhoneNumber(rawCaller)
              : rawCaller;
            const receiver = run.initial_context?.called_number || assistant.name;

            let transcriptData: any = null;
            let durationFromTranscript = 0;

            if (run.transcript_url) {
              try {
                const localMinioTranscriptUrl = `http://127.0.0.1:9000/voice-audio/${run.transcript_url.replace(
                  /^\/+/,
                  ''
                )}`;
                const transcriptResponse = await axios.get(localMinioTranscriptUrl, {
                  timeout: 4000,
                });

                if (transcriptResponse.status === 200 && transcriptResponse.data) {
                  const parsed = this.parseTxtTranscript(transcriptResponse.data);
                  transcriptData = parsed.transcript;
                  durationFromTranscript = parsed.calculatedDuration;
                }
              } catch (e: any) {
                console.warn(
                  `⚠️ Could not read local MinIO transcript for run ${callId}:`,
                  e.message
                );
              }
            }

            let recordingUrl: string | null = null;
            if (run.recording_url) {
              const cleanRecordingPath = run.recording_url.replace(/^recordings\//, '');
              recordingUrl = `/api/v1/telephony/recordings/${cleanRecordingPath}`;
            }

            let finalDuration = Math.round(Number(run.cost_info?.call_duration_seconds || 0));
            if (finalDuration <= 0 && run.duration_seconds) {
              finalDuration = Math.round(Number(run.duration_seconds));
            }
            if (finalDuration <= 0 && run.duration) {
              finalDuration = Math.round(Number(run.duration));
            }
            if (finalDuration <= 0 && durationFromTranscript > 0) {
              finalDuration = durationFromTranscript;
            }

            const existingCallLog = await prisma.callLog.findUnique({
              where: { dograhCallId: callId },
            });

            if (!existingCallLog) {
              const consumedMinutes = Number((finalDuration / 60).toFixed(4));
              if (consumedMinutes > 0) {
                await prisma.user.update({
                  where: { id: assistant.userId },
                  data: {
                    minutesBalance: {
                      decrement: consumedMinutes,
                    },
                  },
                });
                await this.lockUserAssistantsOnQuotaRunout(assistant.userId);
              }

              try {
                await this.syncContactFromCallRun(
                  assistant.id,
                  assistant.userId,
                  rawCaller,
                  callId,
                  new Date(run.created_at || Date.now())
                );
              } catch (crmErr: any) {
                console.warn('⚠️ [CRM UPDATE ERROR]:', crmErr.message);
              }
            }

            const savedCallLog = await prisma.callLog.upsert({
              where: { dograhCallId: callId },
              update: {
                status: this.mapStatus(run.is_completed),
                durationSec: finalDuration,
                recordingUrl,
                transcript: transcriptData,
                ...(run.ended_at ? { endedAt: new Date(run.ended_at) } : {}),
              },
              create: {
                dograhCallId: callId,
                agentId: String(assistant.dograhAgentId || assistant.id),
                agentName: assistant.name,
                callerNumber: cleanCaller,
                receiverNumber: receiver,
                status: this.mapStatus(run.is_completed),
                durationSec: finalDuration,
                recordingUrl,
                transcript: transcriptData,
                startedAt: new Date(run.created_at || Date.now()),
                endedAt: run.ended_at ? new Date(run.ended_at) : null,
              },
            });

            if (!savedCallLog.telegramSentAt) {
              await telegramNotifier.notifyCallIfEligible(savedCallLog.id).catch(() => {});
            }

            syncedCount++;
          }
        } catch (subErr: any) {
          console.warn(
            `Could not sync runs for assistant ${assistant.dograhAgentId}:`,
            subErr.message
          );
        }
      }

      return { success: true, message: `${syncedCount} مکالمه با موفقیت همگام‌سازی شد.` };
    } catch (error: any) {
      console.error('Error syncing logs from Dograh:', error);
      throw new Error('خطا در برقراری ارتباط با سرور دگراه.');
    }
  }

  async syncTelegramEnabledUsers() {
    const users = await prisma.user.findMany({
      where: {
        isActive: true,
        telegramChatId: { not: null },
        telegramEnabled: true,
        assistants: {
          some: {
            dograhAgentId: { not: null },
            addons: { some: { addonSlug: 'telegram', status: 'ACTIVE' } },
          },
        },
      },
      select: { id: true },
    });

    for (const u of users) {
      await this.syncLogsFromDograh(u.id).catch(() => {});
    }
  }

  async handleIncomingWebhook(payload: any) {
    return { success: true, message: 'Webhook received' };
  }

  private mapStatus(isCompleted: boolean): CallStatus {
    return isCompleted ? CallStatus.COMPLETED : CallStatus.FAILED;
  }
}





// import axios from 'axios';
// import fs from 'fs';
// import path from 'path';
// import { prisma } from '../../utils/prisma';
// import { ENV } from '../../config/env';
// import { CallStatus } from '@prisma/client';

// // نرمال‌ساز شماره همراه داخل بک‌کاند
// function normalizePhoneNumber(phone: string): string {
//   if (!phone) return '';
//   let cleaned = phone.replace(/\D/g, '');
//   if (cleaned.startsWith('98')) {
//     cleaned = '0' + cleaned.substring(2);
//   }
//   if (cleaned.length === 10 && cleaned.startsWith('9')) {
//     cleaned = '0' + cleaned;
//   }
//   return cleaned;
// }

// export class TelephonyService {
//   private dograhClient = axios.create({
//     baseURL: ENV.DOGRAH_API_URL,
//     headers: {
//       'X-API-Key': ENV.DOGRAH_API_KEY,
//     },
//     timeout: 10000,
//   });

//   private BASE_VOLUME_PATH = '/var/lib/docker/volumes/dograh_minio-data/_data/voice-audio';

//   private parseTxtTranscript(rawText: string): { 
//     transcript: { role: 'agent' | 'user' | 'system'; message: string }[];
//     calculatedDuration: number;
//   } {
//     if (!rawText || typeof rawText !== 'string') {
//       return { transcript: [], calculatedDuration: 0 };
//     }

//     const lines = rawText.split('\n').map(l => l.trim()).filter(Boolean);
//     const messages: { role: 'agent' | 'user' | 'system'; message: string }[] = [];
//     const timestamps: number[] = [];

//     const lineRegex = /^(?:\[(.*?)\]\s*)?(assistant|agent|bot|user|system)\s*:\s*(.*)$/i;

//     for (const line of lines) {
//       const match = line.match(lineRegex);

//       if (match) {
//         const [, timeStr, rawRole, content] = match;

//         if (timeStr) {
//           const parsedTime = new Date(timeStr).getTime();
//           if (!isNaN(parsedTime)) timestamps.push(parsedTime);
//         }

//         const roleLower = rawRole.toLowerCase();
//         let role: 'agent' | 'user' | 'system' = 'system';
//         if (['assistant', 'agent', 'bot'].includes(roleLower)) {
//           role = 'agent';
//         } else if (roleLower === 'user') {
//           role = 'user';
//         }

//         messages.push({ role, message: content.trim() });
//       } else {
//         if (messages.length > 0) {
//           messages[messages.length - 1].message += '\n' + line;
//         } else {
//           messages.push({ role: 'system', message: line });
//         }
//       }
//     }

//     let calculatedDuration = 0;
//     if (timestamps.length >= 2) {
//       const start = Math.min(...timestamps);
//       const end = Math.max(...timestamps);
//       calculatedDuration = Math.max(0, Math.round((end - start) / 1000));
//     }

//     return { transcript: messages, calculatedDuration };
//   }

//   async syncLogsFromDograh(userId?: string) {
//     try {
//       const assistants = await prisma.assistant.findMany({
//         where: userId ? { userId } : {},
//         select: { id: true, name: true, dograhAgentId: true, userId: true },
//       });

//       let syncedCount = 0;

//       for (const assistant of assistants) {
//         if (!assistant.dograhAgentId) continue;

//         try {
//           const response = await this.dograhClient.get(
//             `/api/v1/workflow/${assistant.dograhAgentId}/runs`,
//             { params: { limit: 50, page: 1, sort_order: 'desc' } }
//           );

//           const runs = response.data?.runs || [];

//           for (const run of runs) {
//             const callId = String(run.id || run.workflow_run_id);
//             const caller = run.initial_context?.caller_number || run.initial_context?.phone_number || run.caller_phone || 'وب چت';
//             const receiver = run.initial_context?.called_number || assistant.name;

//             // ۱. دانلود فیزیکی متن گفتگو مستقیم از پورت لوکال ۹۰۰۰ MinIO
//             let transcriptData: any = null;
//             let durationFromTranscript = 0;

//             if (run.transcript_url) {
//               try {
//                 const localMinioTranscriptUrl = `http://127.0.0.1:9000/voice-audio/${run.transcript_url.replace(/^\/+/, '')}`;
//                 const transcriptResponse = await axios.get(localMinioTranscriptUrl, { timeout: 4000 });
                
//                 if (transcriptResponse.status === 200 && transcriptResponse.data) {
//                   const parsed = this.parseTxtTranscript(transcriptResponse.data);
//                   transcriptData = parsed.transcript;
//                   durationFromTranscript = parsed.calculatedDuration;
//                 }
//               } catch (e: any) {
//                 console.warn(`⚠️ Could not read local MinIO transcript for run ${callId}:`, e.message);
//               }
//             }

//             // لینک پروکسی اختصاصی صوتی
//             let recordingUrl: string | null = null;
//             if (run.recording_url) {
//               const cleanRecordingPath = run.recording_url.replace(/^recordings\//, '');
//               recordingUrl = `/api/v1/telephony/recordings/${cleanRecordingPath}`;
//             }

//             // محاسبه زمان مکالمه
//             let finalDuration = Math.round(Number(run.cost_info?.call_duration_seconds || 0));
//             if (finalDuration <= 0 && run.duration_seconds) {
//               finalDuration = Math.round(Number(run.duration_seconds));
//             }
//             if (finalDuration <= 0 && run.duration) {
//               finalDuration = Math.round(Number(run.duration));
//             }
//             if (finalDuration <= 0 && durationFromTranscript > 0) {
//               finalDuration = durationFromTranscript;
//             }

//             // 🧠 به‌روزرسانی خودکار و کاملاً ایمن تعداد دفعات تماس در جدول مخاطبین CRM
//             const existingCallLog = await prisma.callLog.findUnique({
//               where: { dograhCallId: callId }
//             });

//             // فقط در صورتی شمارنده را افزایش می‌دهیم که این لاگ تماس قبلاً ثبت نشده باشد (برای جلوگیری از دوبار شماری حین همگام‌سازی مجدد)
//             if (!existingCallLog && caller && caller !== 'وب چت' && caller !== 'anonymous' && caller !== 'undefined') {
//               const normalizedPhone = normalizePhoneNumber(caller);
//               try {
//                 await prisma.contact.upsert({
//                   where: {
//                     userId_phoneNumber: {
//                       userId: assistant.userId,
//                       phoneNumber: normalizedPhone
//                     }
//                   },
//                   update: {
//                     totalCalls: { increment: 1 },
//                     lastCallAt: new Date(run.created_at || Date.now())
//                   },
//                   create: {
//                     userId: assistant.userId,
//                     phoneNumber: normalizedPhone,
//                     name: null, // در صورت نداشتن نام فیلد خالی می‌ماند تا حین تماس ابزار save_contact آن را پر کند
//                     totalCalls: 1,
//                     lastCallAt: new Date(run.created_at || Date.now())
//                   }
//                 });
//                 console.log(`💾 [CRM COUNTER] شمارنده تماس برای شماره ${normalizedPhone} با موفقیت افزایش یافت.`);
//               } catch (crmErr: any) {
//                 console.warn('⚠️ [CRM UPDATE ERROR]:', crmErr.message);
//               }
//             }

//             // ذخیره یا آپدیت در PostgreSQL
//             await prisma.callLog.upsert({
//               where: { dograhCallId: callId },
//               update: {
//                 status: this.mapStatus(run.is_completed),
//                 durationSec: finalDuration,
//                 recordingUrl,
//                 transcript: transcriptData,
//               },
//               create: {
//                 dograhCallId: callId,
//                 agentId: String(assistant.dograhAgentId || assistant.id),
//                 agentName: assistant.name,
//                 callerNumber: caller,
//                 receiverNumber: receiver,
//                 status: this.mapStatus(run.is_completed),
//                 durationSec: finalDuration,
//                 recordingUrl,
//                 transcript: transcriptData,
//                 startedAt: new Date(run.created_at || Date.now()),
//                 endedAt: run.ended_at ? new Date(run.ended_at) : null,
//               },
//             });

//             syncedCount++;
//           }
//         } catch (subErr: any) {
//           console.warn(`Could not sync runs for assistant ${assistant.dograhAgentId}:`, subErr.message);
//         }
//       }

//       console.log(`✅ [DOGRAH SYNC SUCCESS] تعداد ${syncedCount} مکالمه با خواندن مستقیم از MinIO همگام‌سازی شد.`);
//       return { success: true, message: `${syncedCount} مکالمه با موفقیت همگام‌سازی شد.` };

//     } catch (error: any) {
//       console.error('Error syncing logs from Dograh:', error);
//       throw new Error('خطا در برقراری ارتباط با سرور دگراه.');
//     }
//   }

//   async handleIncomingWebhook(payload: any) {
//     return { success: true, message: 'Webhook received' };
//   }

//   private mapStatus(isCompleted: boolean): CallStatus {
//     return isCompleted ? CallStatus.COMPLETED : CallStatus.FAILED;
//   }
// }









// //backend/src/modules/telephony/telephony.service.ts
// import axios from 'axios';
// import fs from 'fs';
// import path from 'path';
// import { prisma } from '../../utils/prisma';
// import { ENV } from '../../config/env';
// import { CallStatus } from '@prisma/client';

// function normalizePhoneNumber(phone: string): string {
//   if (!phone) return '';
//   let cleaned = phone.replace(/\D/g, '');
//   if (cleaned.startsWith('98')) {
//     cleaned = '0' + cleaned.substring(2);
//   }
//   if (cleaned.length === 10 && cleaned.startsWith('9')) {
//     cleaned = '0' + cleaned;
//   }
//   return cleaned;
// }

// export class TelephonyService {
//   private dograhClient = axios.create({
//     baseURL: ENV.DOGRAH_API_URL,
//     headers: {
//       'X-API-Key': ENV.DOGRAH_API_KEY,
//     },
//     timeout: 10000,
//   });

//   private BASE_VOLUME_PATH = '/var/lib/docker/volumes/dograh_minio-data/_data/voice-audio';

//   private parseTxtTranscript(rawText: string): { 
//     transcript: { role: 'agent' | 'user' | 'system'; message: string }[];
//     calculatedDuration: number;
//   } {
//     if (!rawText || typeof rawText !== 'string') {
//       return { transcript: [], calculatedDuration: 0 };
//     }

//     const lines = rawText.split('\n').map(l => l.trim()).filter(Boolean);
//     const messages: { role: 'agent' | 'user' | 'system'; message: string }[] = [];
//     const timestamps: number[] = [];

//     const lineRegex = /^(?:\[(.*?)\]\s*)?(assistant|agent|bot|user|system)\s*:\s*(.*)$/i;

//     for (const line of lines) {
//       const match = line.match(lineRegex);

//       if (match) {
//         const [, timeStr, rawRole, content] = match;

//         if (timeStr) {
//           const parsedTime = new Date(timeStr).getTime();
//           if (!isNaN(parsedTime)) timestamps.push(parsedTime);
//         }

//         const roleLower = rawRole.toLowerCase();
//         let role: 'agent' | 'user' | 'system' = 'system';
//         if (['assistant', 'agent', 'bot'].includes(roleLower)) {
//           role = 'agent';
//         } else if (roleLower === 'user') {
//           role = 'user';
//         }

//         messages.push({ role, message: content.trim() });
//       } else {
//         if (messages.length > 0) {
//           messages[messages.length - 1].message += '\n' + line;
//         } else {
//           messages.push({ role: 'system', message: line });
//         }
//       }
//     }

//     let calculatedDuration = 0;
//     if (timestamps.length >= 2) {
//       const start = Math.min(...timestamps);
//       const end = Math.max(...timestamps);
//       calculatedDuration = Math.max(0, Math.round((end - start) / 1000));
//     }

//     return { transcript: messages, calculatedDuration };
//   }

//   // 🔒 غیرفعال‌سازی دستیارهای کاربر در دگراه در صورت اتمام دقایق مکالمه
//   private async lockUserAssistantsOnQuotaRunout(userId: string) {
//     const user = await prisma.user.findUnique({
//       where: { id: userId },
//       include: { assistants: true },
//     });

//     if (user && user.minutesBalance <= 0) {
//       console.log(`🚨 [QUOTA RUNOUT] شارژ کاربر به اتمام رسید (${user.minutesBalance} دقیقه). غیرفعال‌سازی دستیارها در دگراه آغاز شد...`);
//       for (const assistant of user.assistants) {
//         if (assistant.dograhAgentId && assistant.status === 'APPROVED') {
//           try {
//             await this.dograhClient.post(`/api/v1/workflow/${assistant.dograhAgentId}/unpublish`);
//             console.log(`🔒 [QUOTA LOCKED] دستیار ${assistant.name} با آیدی دگراه ${assistant.dograhAgentId} به دلیل اتمام شارژ غیرفعال شد.`);
//           } catch (err: any) {
//             console.warn(`Could not unpublish assistant ${assistant.dograhAgentId}:`, err.message);
//           }
//         }
//       }
//     }
//   }

//   async syncLogsFromDograh(userId?: string) {
//     try {
//       const assistants = await prisma.assistant.findMany({
//         where: userId ? { userId } : {},
//         select: { id: true, name: true, dograhAgentId: true, userId: true },
//       });

//       let syncedCount = 0;

//       for (const assistant of assistants) {
//         if (!assistant.dograhAgentId) continue;

//         try {
//           const response = await this.dograhClient.get(
//             `/api/v1/workflow/${assistant.dograhAgentId}/runs`,
//             { params: { limit: 50, page: 1, sort_order: 'desc' } }
//           );

//           const runs = response.data?.runs || [];

//           for (const run of runs) {
//             const callId = String(run.id || run.workflow_run_id);
//             const caller = run.initial_context?.caller_number || run.initial_context?.phone_number || run.caller_phone || 'وب چت';
//             const receiver = run.initial_context?.called_number || assistant.name;

//             let transcriptData: any = null;
//             let durationFromTranscript = 0;

//             if (run.transcript_url) {
//               try {
//                 const localMinioTranscriptUrl = `http://127.0.0.1:9000/voice-audio/${run.transcript_url.replace(/^\/+/, '')}`;
//                 const transcriptResponse = await axios.get(localMinioTranscriptUrl, { timeout: 4000 });
                
//                 if (transcriptResponse.status === 200 && transcriptResponse.data) {
//                   const parsed = this.parseTxtTranscript(transcriptResponse.data);
//                   transcriptData = parsed.transcript;
//                   durationFromTranscript = parsed.calculatedDuration;
//                 }
//               } catch (e: any) {
//                 console.warn(`⚠️ Could not read local MinIO transcript for run ${callId}:`, e.message);
//               }
//             }

//             let recordingUrl: string | null = null;
//             if (run.recording_url) {
//               const cleanRecordingPath = run.recording_url.replace(/^recordings\//, '');
//               recordingUrl = `/api/v1/telephony/recordings/${cleanRecordingPath}`;
//             }

//             // محاسبه زمان مکالمه
//             let finalDuration = Math.round(Number(run.cost_info?.call_duration_seconds || 0));
//             if (finalDuration <= 0 && run.duration_seconds) {
//               finalDuration = Math.round(Number(run.duration_seconds));
//             }
//             if (finalDuration <= 0 && run.duration) {
//               finalDuration = Math.round(Number(run.duration));
//             }
//             if (finalDuration <= 0 && durationFromTranscript > 0) {
//               finalDuration = durationFromTranscript;
//             }

//             const existingCallLog = await prisma.callLog.findUnique({
//               where: { dograhCallId: callId }
//             });

//             // فقط در صورتی شارژ را کسر و مخاطب را آپدیت می‌کنیم که لاگ تازه باشد
//             if (!existingCallLog) {
              
//               // 💸 کسر اتمیک مدت مکالمه بر حسب دقیقه از کیف پول کاربر پنل اِما
//               const consumedMinutes = Number((finalDuration / 60).toFixed(4));
//               if (consumedMinutes > 0) {
//                 await prisma.user.update({
//                   where: { id: assistant.userId },
//                   data: {
//                     minutesBalance: {
//                       decrement: consumedMinutes
//                     }
//                   }
//                 });
//                 console.log(`💸 [QUOTA DEDUCTED] مقدار ${consumedMinutes} دقیقه از حساب کاربر کسر شد.`);
                
//                 // بررسی فوری وضعیت شارژ و اعمال بلاک در دگراه در صورت صفر شدن حساب
//                 await this.lockUserAssistantsOnQuotaRunout(assistant.userId);
//               }

//               // آپدیت مخاطب
//               if (caller && caller !== 'وب چت' && caller !== 'anonymous' && caller !== 'undefined') {
//                 const normalizedPhone = normalizePhoneNumber(caller);
//                 try {
//                   await prisma.contact.upsert({
//                     where: {
//                       userId_phoneNumber: {
//                         userId: assistant.userId,
//                         phoneNumber: normalizedPhone
//                       }
//                     },
//                     update: {
//                       totalCalls: { increment: 1 },
//                       lastCallAt: new Date(run.created_at || Date.now())
//                     },
//                     create: {
//                       userId: assistant.userId,
//                       phoneNumber: normalizedPhone,
//                       name: null,
//                       totalCalls: 1,
//                       lastCallAt: new Date(run.created_at || Date.now())
//                     }
//                   });
//                 } catch (crmErr: any) {
//                   console.warn('⚠️ [CRM UPDATE ERROR]:', crmErr.message);
//                 }
//               }
//             }

//             // ذخیره لاگ تماس
//             await prisma.callLog.upsert({
//               where: { dograhCallId: callId },
//               update: {
//                 status: this.mapStatus(run.is_completed),
//                 durationSec: finalDuration,
//                 recordingUrl,
//                 transcript: transcriptData,
//               },
//               create: {
//                 dograhCallId: callId,
//                 agentId: String(assistant.dograhAgentId || assistant.id),
//                 agentName: assistant.name,
//                 callerNumber: caller,
//                 receiverNumber: receiver,
//                 status: this.mapStatus(run.is_completed),
//                 durationSec: finalDuration,
//                 recordingUrl,
//                 transcript: transcriptData,
//                 startedAt: new Date(run.created_at || Date.now()),
//                 endedAt: run.ended_at ? new Date(run.ended_at) : null,
//               },
//             });

//             syncedCount++;
//           }
//         } catch (subErr: any) {
//           console.warn(`Could not sync runs for assistant ${assistant.dograhAgentId}:`, subErr.message);
//         }
//       }

//       console.log(`✅ [DOGRAH SYNC SUCCESS] مجموع ${syncedCount} تماس سنکرون و کسر شارژ دقیق اعشاری انجام شد.`);
//       return { success: true, message: `${syncedCount} مکالمه با موفقیت همگام‌سازی شد.` };

//     } catch (error: any) {
//       console.error('Error syncing logs from Dograh:', error);
//       throw new Error('خطا در برقراری ارتباط با سرور دگراه.');
//     }
//   }

//   async handleIncomingWebhook(payload: any) {
//     return { success: true, message: 'Webhook received' };
//   }

//   private mapStatus(isCompleted: boolean): CallStatus {
//     return isCompleted ? CallStatus.COMPLETED : CallStatus.FAILED;
//   }
// }