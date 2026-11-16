//emapanel/backend/src/modules/assistants/dograh.utils.ts
import crypto from 'crypto';
import { execSync } from 'child_process';
import axios from 'axios';
import { ENV } from '../../config/env';
export const DOGRAH_PG_CONTAINER = process.env.DOGRAH_PG_CONTAINER || 'dograh-postgres-1';
// 🚩 نام دقیق کانتینر بر اساس docker ps سرور

export const EMA_TOOLS_START_MARKER = '<!-- === EMA_AUTOMATED_TOOLS_START === -->';
export const EMA_TOOLS_END_MARKER   = '<!-- === EMA_AUTOMATED_TOOLS_END === -->';

/**
 * دریافت هدرهای احراز هویت اختصاصی داگراه
 */
export function getDograhHeaders() {
  return {
    headers: {
      'X-API-Key': ENV.DOGRAH_API_KEY || '',
      'Content-Type': 'application/json',
    }
  };
}

/**
 * اجرای مستقیم کوئری SQL در کانتینر دیتابیس داگراه با پایداری بالا
 */
export function runDograhQuery(sql: string): boolean {
  try {
    execSync(
      `docker exec -i ${DOGRAH_PG_CONTAINER} psql -U postgres -d postgres`,
      { input: sql, encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'] }
    );
    console.log(`🗄️ [DOGRAH DB SUCCESS]: کوئری دیتابیس با موفقیت در داگراه اعمال شد.`);
    return true;
  } catch (err: any) {
    console.error('⚠️ [DOGRAH DB ERROR]: خطا در ثبت کوئری دیتابیس داگراه:', err.stderr || err.message);
    return false;
  }
}

/**
 * تولید UUID پایدار و قطعی بر اساس متن ورودی
 */
export function generateDeterministicUUID(input: string): string {
  const hash = crypto.createHash('sha1').update(input).digest('hex');
  return [
    hash.substring(0, 8),
    hash.substring(8, 12),
    `4${hash.substring(13, 16)}`,
    `a${hash.substring(17, 20)}`,
    hash.substring(20, 32)
  ].join('-');
}

/**
 * پاکسازی رشته‌های متنی برای دستورات SQL
 */
export function escapeSqlString(str: string): string {
  if (!str) return '';
  return str.replace(/'/g, "''");
}

/**
 * 🚀 دریافت مستقیم ورک‌فلو از خود دیتابیس داگراه
 */
export async function fetchDograhWorkflow(dograhAgentId: string): Promise<any | null> {
  if (!dograhAgentId) return null;

  // ۱. روش اصلی: خواندن زنده و مستقیم از کانتینر دیتابیس داگراه
  try {
    const sql = `SELECT workflow_definition FROM workflows WHERE id::text = '${dograhAgentId}' LIMIT 1;`;
    const output = execSync(
      `docker exec -i ${DOGRAH_PG_CONTAINER} psql -U postgres -d postgres -t -A`,
      { input: sql, encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'] }
    ).trim();

    if (output && output.startsWith('{')) {
      const parsedDef = JSON.parse(output);
      console.log(`✅ [DOGRAH DB READ SUCCESS]: ورک‌فلو دستیار ${dograhAgentId} مستقیماً از دیتابیس داگراه خوانده شد.`);
      return {
        id: dograhAgentId,
        workflow_definition: parsedDef
      };
    }
  } catch (dbErr: any) {
    console.warn(`⚠️ [DOGRAH DB READ WARN]: خواندن مستقیم از دیتابیس با پیام مواجه شد:`, dbErr.message);
  }

  // ۲. روش پشتیبان: استعلام از طریق روت HTTP API داگراه
  if (ENV.DOGRAH_API_KEY && ENV.DOGRAH_API_URL) {
    try {
      const res = await axios.get(
        `${ENV.DOGRAH_API_URL}/api/v1/workflow/${dograhAgentId}`,
        getDograhHeaders()
      );

      if (res.data?.workflow_definition) {
        const def = typeof res.data.workflow_definition === 'string'
          ? JSON.parse(res.data.workflow_definition)
          : res.data.workflow_definition;

        console.log(`✅ [DOGRAH API READ SUCCESS]: ورک‌فلو دستیار ${dograhAgentId} از API داگراه دریافت شد.`);
        return {
          ...res.data,
          workflow_definition: def
        };
      }
    } catch (apiErr: any) {
      console.warn(`⚠️ [DOGRAH API READ WARN]: درخواست API داگراه با خطا مواجه شد:`, apiErr.response?.data || apiErr.message);
    }
  }

  return null;
}

/**
 * ارسال و ذخیره ساختار جدید ورک‌فلو به داگراه (با لاگ کامل و باز خطاهای جیسون)
 */
export async function updateDograhWorkflow(dograhAgentId: string, workflowPayload: any): Promise<boolean> {
  try {
    await axios.put(
      `${ENV.DOGRAH_API_URL}/api/v1/workflow/${dograhAgentId}`,
      workflowPayload,
      getDograhHeaders()
    );
    console.log(`📤 [DOGRAH WORKFLOW UPDATED]: تغییرات ورک‌فلو دستیار ${dograhAgentId} در سرور داگراه ذخیره شد.`);
    return true;
  } catch (error: any) {
    // 🌟 این خط به ما دقیقاً می‌گوید کجای آرایه نودها مشکل داشته است:
    console.error(`❌ [DOGRAH UPDATE ERROR]: خطا در آپدیت ورک‌فلو:`, JSON.stringify(error.response?.data, null, 2));
    throw error;
  }
}

/**
 * انتشار (Publish) دستیار در سرور داگراه
 */
export async function publishDograhWorkflow(dograhAgentId: string): Promise<void> {
  try {
    await axios.post(
      `${ENV.DOGRAH_API_URL}/api/v1/workflow/${dograhAgentId}/publish`,
      {},
      getDograhHeaders()
    );
    console.log(`🚀 [DOGRAH PUBLISHED]: دستیار ${dograhAgentId} در داگراه با موفقیت منتشر گردید.`);
  } catch (error: any) {
    console.warn(`⚠️ [DOGRAH PUBLISH WARN]: خطا در پابلیش داگراه:`, error.response?.data || error.message);
  }
}

/**
 * الگوی ادغام پرامپت ابزارها
 */
export function mergeStartCallPrompt(existingPrompt: string, newToolsPrompt: string): string {
  const current = (existingPrompt || '').trim();
  const toolsWrapped = `${EMA_TOOLS_START_MARKER}\n${newToolsPrompt.trim()}\n${EMA_TOOLS_END_MARKER}`;

  const markerRegex = new RegExp(`${EMA_TOOLS_START_MARKER}[\\s\\S]*?${EMA_TOOLS_END_MARKER}`, 'g');
  
  if (markerRegex.test(current)) {
    return current.replace(markerRegex, toolsWrapped);
  }

  if (current.length > 0) {
    return `${current}\n\n${toolsWrapped}`;
  }

  return toolsWrapped;
}