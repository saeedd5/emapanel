import { prisma } from './utils/prisma';
import { decrypt } from './utils/crypto';
import axios from 'axios';

async function checkWoo() {
  try {
    const plugin = await prisma.assistantPlugin.findFirst({
      where: { pluginSlug: 'woocommerce' }
    });

    if (!plugin) {
      console.log("❌ هیچ کانفیگ فعال ووکامرسی در دیتابیس یافت نشد.");
      return;
    }

    const config = JSON.parse(decrypt(plugin.encryptedConfig));
    console.log("⚙️ مشخصات ووکامرس دیسکریپت شده:");
    console.log("------------------------------------------");
    console.log("آدرس سایت:", config.siteUrl);
    console.log("کلید CK:", config.consumerKey.substring(0, 10) + "...");
    console.log("کلید CS:", config.consumerSecret.substring(0, 10) + "...");
    console.log("------------------------------------------\n");

    console.log("🔄 در حال تست برقراری ارتباط زنده از این سرور به دامنه شما...");
    
    const start = Date.now();
    // فرستادن یک رکوئست معمولی به هوم‌پیج سایت مشتری
    const res = await axios.get(config.siteUrl, { 
      timeout: 10000,
      headers: { 'User-Agent': 'Mozilla/5.0' }
    });
    
    console.log(`✅ موفقیت‌آمیز! سرور توانست در ${Date.now() - start} میلی‌ثانیه به سایت وصل شود. وضعیت پاسخ:`, res.status);

  } catch (err: any) {
    console.error("❌ خطا در اتصال شبکه سرور به سایت هدف:");
    console.error("پیام خطا:", err.message);
    if (err.code) {
      console.error("کد خطای سیستمی لینوکس:", err.code);
    }
  } finally {
    process.exit(0);
  }
}

checkWoo();
