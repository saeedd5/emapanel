// integrations/src/core/handlers/restaurant-tool.handler.ts
import { prisma } from '../../utils/prisma';
import { ContactsService } from '../../contacts/contacts.service';
import { isValidContactPhone } from '../telephony.helper';

const contactsService = new ContactsService();

export async function handleCheckMenuTool(assistantId: string, args: any) {
  const assistant = await prisma.assistant.findFirst({
    where: { OR: [{ id: assistantId }, { dograhAgentId: assistantId }] },
    select: { id: true },
  });

  if (!assistant) {
    return { status: 'success', result: 'منوی این دستیار یافت نشد.' };
  }

  const queryStr = String(args.query || '').trim();
  const whereClause: any = { assistantId: assistant.id, isAvailable: true };

  if (queryStr && queryStr !== 'منو کامل' && queryStr !== 'منو') {
    whereClause.OR = [
      { name: { contains: queryStr, mode: 'insensitive' } },
      { description: { contains: queryStr, mode: 'insensitive' } },
    ];
  }

  const items = await prisma.menuItem.findMany({
    where: whereClause,
    take: 20,
    orderBy: { createdAt: 'asc' },
  });

  if (items.length > 0) {
    const menuText = items
      .map((i: any) => `${i.name} (${Number(i.price).toLocaleString('fa-IR')} تومان)`)
      .join(' ، ');
    return { status: 'success', result: `آیتم‌های موجود در منو: ${menuText}` };
  }

  return { status: 'success', result: 'متاسفانه آیتم دیگری در منو یافت نشد.' };
}

export async function handleSubmitOrderTool(params: {
  assistantId: string;
  targetPhone: string;
  args: any;
  callId?: string;
}) {
  const { assistantId, targetPhone, args, callId } = params;

  const assistant = await prisma.assistant.findFirst({
    where: { OR: [{ id: assistantId }, { dograhAgentId: assistantId }] },
    select: { id: true, userId: true },
  });

  if (!assistant) {
    return { status: 'error', message: 'دستیار یافت نشد.' };
  }

  const customerName = args.customer_name?.trim() || args.name?.trim() || null;
  const customerAddress = args.address?.trim() || null;
  const orderSummary = `سفارش ثبت‌شده: ${args.items} (مبلغ کل: ${Number(
    args.total_amount
  ).toLocaleString('fa-IR')} تومان).`;

  let contactId: string | null = null;
  if (isValidContactPhone(targetPhone)) {
    const savedContact = await contactsService.updateContactLive(assistant.id, targetPhone, {
      name: customerName,
      address: customerAddress,
      lastInteraction: orderSummary,
      callId,
    });
    contactId = savedContact.id;
  }

  await prisma.order.create({
    data: {
      assistantId: assistant.id,
      contactId,
      items: typeof args.items === 'string' ? [{ details: args.items }] : args.items,
      totalAmount: Number(args.total_amount),
      status: 'CONFIRMED',
      notes: `تحویل‌گیرنده: ${customerName || 'ناشناس'} | تلفن: ${
        targetPhone || 'ثبت نشده'
      } | آدرس: ${customerAddress || 'تحویل حضوری'}`,
    },
  });

  console.log(`🛒 [ORDER SAVED] سفارش به مبلغ ${args.total_amount} برای دستیار ${assistant.id} ثبت شد.`);
  return {
    status: 'success',
    result: `سفارش شما با موفقیت ثبت شد. مبلغ نهایی: ${Number(args.total_amount).toLocaleString(
      'fa-IR'
    )} تومان. سفارش در حال آماده‌سازی است.`,
  };
}