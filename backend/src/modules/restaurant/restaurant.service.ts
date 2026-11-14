// emapanel/backend/src/modules/restaurant/restaurant.service.ts
import { prisma } from '../../utils/prisma';
import { AssistantsService } from '../assistants/assistants.service';

export class RestaurantService {
  private assistantsService = new AssistantsService();

  async getMenu(assistantId: string) {
    return prisma.menuItem.findMany({
      where: { assistantId },
      orderBy: { createdAt: 'asc' },
    });
  }

  async saveMenu(assistantId: string, items: { name: string; price: number | string; description?: string }[]) {
    await prisma.menuItem.deleteMany({
      where: { assistantId }
    });

    if (!items || items.length === 0) {
      await this.assistantsService.compileAndPublishWorkflow(assistantId).catch(() => {});
      return { success: true, count: 0 };
    }

    const dataToInsert = items.slice(0, 250).map(item => ({
      assistantId,
      name: item.name.trim(),
      price: Number(String(item.price).replace(/\D/g, '')),
      description: item.description?.trim() || null,
      isAvailable: true
    }));

    await prisma.menuItem.createMany({
      data: dataToInsert
    });

    try {
      await this.assistantsService.compileAndPublishWorkflow(assistantId);
    } catch (err: any) {
      console.warn('خطا در انتشار خودکار دگراه:', err.message);
    }

    return { success: true, count: dataToInsert.length };
  }

  async updateItemPrice(itemId: string, newPrice: number | string) {
    const numericPrice = Number(String(newPrice).replace(/\D/g, ''));
    
    const updated = await prisma.menuItem.update({
      where: { id: itemId },
      data: { price: numericPrice }
    });

    try {
      await this.assistantsService.compileAndPublishWorkflow(updated.assistantId);
    } catch (err: any) {
      console.warn('خطا در انتشار سریع دگراه:', err.message);
    }

    return updated;
  }

  async getDashboardData(assistantId: string) {
    const assistant = await prisma.assistant.findUnique({
      where: { id: assistantId },
      select: { id: true, name: true, dograhAgentId: true, userId: true }
    });

    if (!assistant) return { orders: [], menuItems: [], recentCalls: [] };

    const [orders, menuItems, rawCalls] = await Promise.all([
      prisma.order.findMany({
        where: { assistantId: assistant.id },
        take: 10,
        orderBy: { createdAt: 'asc' },
        include: { contact: { select: { name: true, phoneNumber: true } } }
      }),
      prisma.menuItem.findMany({
        where: { assistantId: assistant.id },
        orderBy: { createdAt: 'asc' }
      }),
      assistant.dograhAgentId ? prisma.callLog.findMany({
        where: { agentId: assistant.dograhAgentId },
        take: 6,
        orderBy: { startedAt: 'desc' }
      }) : Promise.resolve([])
    ]);

    const contacts = await prisma.contact.findMany({
      where: { userId: assistant.userId }
    });
    const contactMap = new Map(contacts.map(c => [c.phoneNumber, c]));

    const recentCalls = rawCalls.map(c => {
      const phone = c.callerNumber || '-';
      const contact = contactMap.get(phone);
      
      let metadata: any = {};
      try {
        metadata = typeof contact?.metadata === 'string' ? JSON.parse(contact.metadata) : (contact?.metadata || {});
      } catch { metadata = {}; }

      return {
        id: c.id,
        phone,
        name: contact?.name || 'کاربر ناشناس',
        summary: metadata.last_interaction || 'مکالمه صوتی انجام شد',
        count: contact?.totalCalls || 1,
        durationSec: c.durationSec,
        startedAt: c.startedAt
      };
    });

    return {
      orders,
      menuItems,
      recentCalls
    };
  }
}
