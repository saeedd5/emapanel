//emapanel/backend/src/modules/billing/payment.gateway.ts
import axios from 'axios';
import { ENV } from '../../config/env';

export interface PaymentRequest {
  invoiceId: string;
  amount: number; // به ریال برای بیت‌پی
  description: string;
  userPhone: string;
  callbackUrl: string;
}

export interface PaymentInitResult {
  isMock: boolean;
  paymentUrl: string;
  transId?: string;
}

export interface IPaymentGateway {
  initiatePayment(req: PaymentRequest): Promise<PaymentInitResult>;
  verifyPayment(transId: string, idGet: string): Promise<{ isSuccess: boolean; factorId?: string; cardNum?: string }>;
}

// ۱. درگاه شبیه‌ساز پرداخت (دکمه تست پرداخت)
export class MockPaymentGateway implements IPaymentGateway {
  async initiatePayment(req: PaymentRequest): Promise<PaymentInitResult> {
    return {
      isMock: true,
      paymentUrl: `${req.callbackUrl}?mock_invoice_id=${req.invoiceId}&status=success`,
      transId: 'mock_trans_' + Date.now(),
    };
  }

  async verifyPayment(transId: string, idGet: string) {
    return { isSuccess: true, factorId: idGet, cardNum: '6037********1234' };
  }
}

// ۲. درگاه رسمی بیت‌پی (BitPay Payment Gateway v2.2)
export class BitPayPaymentGateway implements IPaymentGateway {
  private api = process.env.BITPAY_API_KEY || '';

  async initiatePayment(req: PaymentRequest): Promise<PaymentInitResult> {
    try {
      // ارسال طبق مستندات bitpay.ir/payment/gateway-send
      const response = await axios.post(
        'https://bitpay.ir/payment/gateway-send',
        new URLSearchParams({
          api: this.api,
          amount: String(req.amount * 10), // تبدیل تومان به ریال
          redirect: req.callbackUrl,
          factorId: req.invoiceId,
          name: req.userPhone,
          description: req.description,
        }),
        { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
      );

      const idGet = Number(response.data);
      if (idGet > 0) {
        return {
          isMock: false,
          paymentUrl: `https://bitpay.ir/payment/gateway-${idGet}-get`,
          transId: String(idGet),
        };
      }

      throw new Error(`خطای بیت‌پی با کد: ${response.data}`);
    } catch (error: any) {
      console.error('BitPay Init Error:', error.message);
      throw new Error('خطا در برقراری ارتباط با درگاه پرداخت بیت‌پی');
    }
  }

  async verifyPayment(transId: string, idGet: string) {
    try {
      // اعتبارسنجی طبق مستندات bitpay.ir/payment/gateway-result-second
      const response = await axios.post(
        'https://bitpay.ir/payment/gateway-result-second',
        new URLSearchParams({
          api: this.api,
          trans_id: transId,
          id_get: idGet,
        }),
        { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
      );

      const result = Number(response.data);
      return { isSuccess: result === 1 };
    } catch (error) {
      return { isSuccess: false };
    }
  }
}

export const getPaymentGateway = (forceMock = false): IPaymentGateway => {
  if (forceMock || !process.env.BITPAY_API_KEY) {
    return new MockPaymentGateway();
  }
  return new BitPayPaymentGateway();
};
