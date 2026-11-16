// backend/src/modules/support/agent/action.types.ts
export interface ActionField {
  key: string;
  label: string;
  example?: string;
}

export interface ChatActionButton {
  label: string;
  prompt?: string;
  route?: string;
}

export interface ChatTimerPayload {
  phoneNumber: string;
  assistantName: string;
  expiresAt: number;
  durationSeconds: number;
  attempt: number;
  maxAttempts: number;
}

export interface ChatRichWidgetPayload {
  id: string;
  html: string;
  css: string;
}

export interface PendingActionState {
  actionId: string;
  params: Record<string, any>;
  awaitingConfirmation?: boolean;
  confirmLabel?: string;
  updatedAt: string;
}

export interface AgentContext {
  userId: string;
  userRole: 'USER' | 'ADMIN';
  phoneNumber: string;
  userName: string | null;
}

export interface ActionExecutionResult {
  replyText?: string;
  data?: any;
  savedName?: string | null;
  actionButton?: ChatActionButton;
  actionButtons?: ChatActionButton[];
  timer?: ChatTimerPayload;
  richWidget?: ChatRichWidgetPayload;
}

export interface ActionDefinition {
  id: string;
  summary: string;
  paramHints?: string;
  adminOnly?: boolean;
  needsAssistant?: boolean;
  requiredAddon?: 'restaurant' | 'booking';
  requiresConfirmation?: boolean;
  requiredFields: ActionField[];
  predefinedIntro: string;
  customMissingPrompt?: string;
  hasMissingCustomCheck?: (params: Record<string, any>) => string | null;
  getConfirmLabel?: (params: Record<string, any>) => string;
  execute: (params: Record<string, any>, ctx: AgentContext) => Promise<ActionExecutionResult>;
}