const { PrismaClient } = require('@prisma/client');
const fs = require('fs');

const prisma = new PrismaClient();

async function exportContacts() {
  console.log('⏳ در حال خواندن داده‌ها...');

  // فقط استخراج سه فیلد مد نظر شما
  const contacts = await prisma.contact.findMany({
    select: {
      name: true,
      phoneNumber: true,
      metadata: true,
    },
    orderBy: {
      createdAt: 'desc',
    },
  });

  if (contacts.length === 0) {
    console.log('⚠️ هیچ داده‌ای یافت نشد!');
    return;
  }

  // عناوین ستون‌ها در اکسل
  const headers = ['نام', 'شماره موبایل', 'متادیتا'];

  // پردازش ردیف‌ها
  const rows = contacts.map((c) => {
    const name = c.name || '';
    const phone = c.phoneNumber || '';
    
    // تبدیل متادیتا (که فرمت Json دارد) به متن خوانا
    const metadataStr = c.metadata ? JSON.stringify(c.metadata) : '{}';

    return [name, phone, metadataStr];
  });

  // ساخت فرمت استاندارد CSV و اسکیپ کردن کاراکترها
  const csvContent = [
    headers.join(','),
    ...rows.map((row) =>
      row.map((val) => `"${String(val).replace(/"/g, '""')}"`).join(',')
    ),
  ].join('\r\n');

  // ذخیره فایل با انکودینگ UTF-8 BOM جهت نمایش بدون مشکل حروف فارسی در اکسل
  fs.writeFileSync('contacts.csv', '\uFEFF' + csvContent, 'utf-8');

  console.log(`✅ انجام شد! تعداد ${contacts.length} رکورد در فایل "contacts.csv" ذخیره شد.`);
}

exportContacts()
  .catch((e) => console.error('❌ خطا در اجرا:', e))
  .finally(async () => await prisma.$disconnect());