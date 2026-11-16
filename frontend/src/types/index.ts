//emapanel/frontend/src/types/index.ts
export type Role = 'USER' | 'ADMIN';

export interface User {
  id: string;
  phoneNumber: string;
  role: Role;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ApiResponse<T = any> {
  success: boolean;
  message?: string;
  data: T;
  errors?: Array<{ field: string; message: string }>;
}

export interface AuthResponse {
  success: boolean;
  data: {
    accessToken: string;
    refreshToken: string;
    user: User;
  };
}

export interface AuthData {
  accessToken: string;
  refreshToken: string;
  user: User;
}

export interface DashboardStats {
  totalCalls: number;
  todayCalls: number;
  successfulCalls: number;
  totalDurationMinutes: number;
  successRate: string;
}

export interface TranscriptMessage {
  role: 'agent' | 'user' | string;
  message: string;
}

export interface CallLog {
  id: string;
  dograhCallId?: string;
  agentId?: string;
  agentName?: string;
  callerNumber: string;
  receiverNumber: string;
  status: string;
  durationSec: number;
  recordingUrl?: string;
  transcript?: TranscriptMessage[] | string;
  metadata?: any;
  startedAt?: string;
  endedAt?: string;
  createdAt: string;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface CallsData {
  items: CallLog[];
  pagination: Pagination;
}

export interface WhitelistItem {
  id: string;
  phoneNumber: string;
  note?: string;
  createdAt: string;
}

export interface UsersData {
  users: User[];
  total: number;
  page: number;
  totalPages: number;
}

// تایپ‌های مربوط به مارکت‌پلیس و سیستم مالی
export interface Addon {
  id: string;
  slug: 'woocommerce' | 'booking' | 'contacts' | string;
  title: string;
  description: string;
  priceYearly: number;
  icon: string;
  isActive: boolean;
}

export interface Subscription {
  addonSlug: string;
  title: string;
  status: 'ACTIVE' | 'EXPIRED' | string;
  startsAt: string;
  expiresAt: string;
  isExpired: boolean;
}

export interface InvoiceData {
  invoiceId: string;
  paymentUrl: string;
  isMock: boolean;
}
