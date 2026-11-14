import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  await prisma.addon.upsert({
    where: { slug: 'restaurant' },
    update: {
      title: 'مدیریت رستوران و ثبت سفارش',
      description: 'ثبت منوی غذا، قیمت‌دهی، ثبت سفارشات زنده توسط هوش مصنوعی و گزارش‌گیری مالی.',
      priceYearly: 0, // قیمت را می‌توانید به دلخواه تغییر دهید
      icon: 'Utensils', // آیکون برای فرانت‌اند
      isActive: true,
    },
    create: {
      slug: 'restaurant',
      title: 'مدیریت رستوران و ثبت سفارش',
      description: 'ثبت منوی غذا، قیمت‌دهی، ثبت سفارشات زنده توسط هوش مصنوعی و گزارش‌گیری مالی.',
      priceYearly: 0,
      icon: 'Utensils',
      isActive: true,
    },
  });
  console.log('✅ افزونه رستوران با موفقیت به کاتالوگ اضافه شد.');
}

main()
  .catch(e => console.error(e))
  .finally(() => prisma.$disconnect());