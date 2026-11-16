// integrations/src/core/handlers/woocommerce-tool.handler.ts
import { Request } from 'express';
import { WooCommerceService } from '../../woocommerce/woocommerce.service';
import { optimizePersianSearchQuery, isCatalogOrGeneralRequest } from '../telephony.helper';

const wooService = new WooCommerceService();

export async function handleWooCommerceTool(paramsInput: {
  req: Request;
  body: any;
  args: any;
  assistantId: string;
  targetPhone: string;
}) {
  const { req, body, args, assistantId, targetPhone } = paramsInput;

  let plugin = body?.plugin || '';
  let action = body?.action || '';
  let params: any = body?.params || {};
  const actionFromUrl = (req.query.action as string) || '';

  if (!plugin) {
    if (
      action === 'check_orders' ||
      actionFromUrl === 'check_orders' ||
      body?.tool === 'check_customer_orders' ||
      args.check_orders !== undefined ||
      args.order_id !== undefined
    ) {
      plugin = 'woocommerce';
      action = 'get_orders';
      params = { phone: targetPhone || '', orderId: args.order_id };
    } else if (args.product_name || args.product) {
      plugin = 'woocommerce';
      const rawQuery = String(args.product_name || args.product).trim();
      if (isCatalogOrGeneralRequest(rawQuery)) {
        action = 'get_latest';
        params = {};
      } else {
        action = 'search';
        params = { query: optimizePersianSearchQuery(rawQuery) };
      }
    }
  }

  if (plugin !== 'woocommerce') {
    return null;
  }

  const wooResult: any = await wooService.execute(assistantId, action as any, params);

  if (action === 'get_orders') {
    const ordersList: any[] = Array.isArray(wooResult) ? wooResult : [];
    const textSummary =
      ordersList.length > 0
        ? `سفارشات ثبت‌شده با شماره شما عبارتند از: ${ordersList
            .map(
              (o: any) =>
                `سفارش شماره ${o.order_id} ثبت‌شده در تاریخ ${o.date} با وضعیت «${o.status}» به مبلغ ${o.total} تومان، شامل ${o.items}.`
            )
            .join(' همچنین ')}`
        : `سفارشی با شماره تماس شما در فروشگاه پیدا نشد.`;
    return { status: 'success', result: textSummary, orders: ordersList };
  }

  const productsList: any[] = Array.isArray(wooResult) ? wooResult : [];
  let textSummary = '';

  if (action === 'get_latest') {
    textSummary =
      productsList.length > 0
        ? `جدیدترین محصولات فروشگاه عبارتند از: ${productsList
            .map((p: any, index: number) => {
              const rawPrice = p.price ? Number(String(p.price).replace(/[^0-9]/g, '')) : 0;
              const priceText = rawPrice > 0 ? `${rawPrice.toLocaleString('fa-IR')} تومان` : 'تماس بگیرید';
              const stock =
                p.stock_status === 'ناموجود' || p.stock_status === 'outofstock' ? '(ناموجود)' : '';
              return `${index + 1}- ${p.name} به قیمت ${priceText} ${stock}`.trim();
            })
            .join(' ، ')}. جزئیات بیشتری می‌خواهید؟`
        : 'در حال حاضر محصولی در فروشگاه ثبت نشده است.';
  } else {
    textSummary =
      productsList.length > 0
        ? productsList
            .map((p: any) => {
              const rawPrice = p.price ? Number(String(p.price).replace(/[^0-9]/g, '')) : 0;
              const priceText = rawPrice > 0 ? `${rawPrice.toLocaleString('fa-IR')} تومان` : 'تماس بگیرید';
              const stockStatus =
                p.stock_status === 'ناموجود' || p.stock_status === 'outofstock'
                  ? 'در حال حاضر ناموجود است'
                  : 'موجود است';
              return `محصول «${p.name}» با قیمت ${priceText}، ${stockStatus}.`;
            })
            .join(' همچنین ')
        : `محصولی با نام «${params.query || ''}» یافت نشد.`;
  }

  return { status: 'success', result: textSummary, products: productsList };
}