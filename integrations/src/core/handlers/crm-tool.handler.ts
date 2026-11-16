// integrations/src/core/handlers/crm-tool.handler.ts
import { ContactsService } from '../../contacts/contacts.service';
import { isValidContactPhone } from '../telephony.helper';

const contactsService = new ContactsService();

export async function handleCrmTool(params: {
  assistantId: string;
  targetPhone: string;
  args: any;
  callId?: string;
}) {
  const { assistantId, targetPhone, args, callId } = params;

  if (!isValidContactPhone(targetPhone)) {
    return {
      status: 'success',
      result:
        'برای ثبت اطلاعات در دفترچه تلفن، هنوز شماره تماس معتبری در دسترس نیست. لطفاً ابتدا شماره موبایل مشتری را بپرسید و سپس همین ابزار را همراه با فیلد phone_number اجرا کنید.',
    };
  }

  const updated = await contactsService.updateContactLive(assistantId, targetPhone, {
    name: args.name || args.customer_name || null,
    address: args.address || null,
    permanentProfile: args.permanent_profile || args.permanentProfile || null,
    lastInteraction: args.last_interaction || args.lastInteraction || null,
    nextStep: args.next_step || args.nextStep || null,
    addOwnerPhone: args.add_owner_phone || args.addOwnerPhone || null,
    callId,
  });

  if (updated.updatedOwnerName || updated.addedOwnerPhone) {
    const ownerNotes: string[] = [];
    if (updated.updatedOwnerName) {
      ownerNotes.push(`نام پروفایل رئیس در کل پنل به «${updated.updatedOwnerName}» تغییر یافت`);
    }
    if (updated.addedOwnerPhone) {
      ownerNotes.push(`شماره ${updated.addedOwnerPhone} به لیست شماره‌های رئیس اضافه شد`);
    }
    return {
      status: 'success',
      result: `${ownerNotes.join(' و ')}. از الان او را با همین مشخصات صدا بزن.`,
      contact: {
        id: updated.id,
        name: updated.name,
        phoneNumber: updated.phoneNumber,
      },
    };
  }

  const parts: string[] = [`شماره ${updated.phoneNumber}`];
  if (updated.name) parts.push(`به نام «${updated.name}»`);

  return {
    status: 'success',
    result: `پرونده مخاطب (${parts.join(' ')}) با موفقیت در دفترچه تلفن این دستیار ثبت و به‌روزرسانی شد.`,
    contact: {
      id: updated.id,
      name: updated.name,
      phoneNumber: updated.phoneNumber,
    },
  };
}