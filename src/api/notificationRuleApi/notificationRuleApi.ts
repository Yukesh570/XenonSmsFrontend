import api from "../../api/axiosInstance";
import type { NotificationSeverity } from "../notificationEventTypeApi/notificationEventTypeApi";

export type RuleScope = "CLIENT" | "VENDOR" | "COMPANY" | "GLOBAL";

export type ThresholdOperator = "<" | "<=" | ">" | ">=" | "==";

export type RecipientType = "ROLE" | "USER" | "CLIENT_CONTACT";

export type RoleCode =
  | "NOC"
  | "AM"
  | "SUPPORT"
  | "FINANCE"
  | "MANAGEMENT"
  | "LEGAL";

export type ContactType =
  | "COMPANY_EMAIL"
  | "BILLING_EMAIL"
  | "SUPPORT_EMAIL";

export type NotificationChannel =
  | "IN_APP"
  | "PORTAL"
  | "EMAIL"
  | "SLACK"
  | "TEAMS"
  | "WEBHOOK"
  | "SMS"
  | "WHATSAPP";

export interface NotificationRuleRecipientData {
  id?: number | null;
  recipientType: RecipientType;
  roleCode?: RoleCode | null;
  user?: number | null;
  contactType?: ContactType | null;
  channel: NotificationChannel;
  minimumSeverity?: NotificationSeverity | null;
  notifyOnOpen: boolean;
  notifyOnRepeat: boolean;
  notifyOnResolve: boolean;
  isEnabled: boolean;
}

export interface NotificationRuleData {
  id?: number;
  eventType: number | null;
  eventTypeDetail?: { id: number; code: string; name: string } | null;
  scope?: RuleScope;
  company?: number | null;
  client?: number | null;
  vendor?: number | null;
  operator?: ThresholdOperator | null;
  thresholdValue?: string | null;
  windowMinutes?: number | null;
  severity: NotificationSeverity;
  cooldownSeconds: number;
  repeatIntervalSeconds: number;
  isEnabled: boolean;
  createdAt?: string;
  updatedAt?: string;
  recipients: NotificationRuleRecipientData[];
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

// GET
export const getNotificationRulesApi = async (
  module: string,
  page: number = 1,
  pageSize: number = 10,
  searchParams?: Record<string, any>
): Promise<PaginatedResponse<NotificationRuleData>> => {
  const params: any = {
    page: page,
    page_size: pageSize,
    ...searchParams,
  };
  const response = await api.get(`/notificationrule/${module}/`, { params });
  return response.data;
};

// GET single
export const getNotificationRuleApi = async (
  id: number,
  module: string
): Promise<NotificationRuleData> => {
  const response = await api.get(`/notificationrule/${module}/${id}/`);
  return response.data;
};

// POST
export const createNotificationRuleApi = async (
  data: any,
  module: string
): Promise<NotificationRuleData> => {
  const response = await api.post(`/notificationrule/${module}/`, data);
  return response.data;
};

// PUT
export const updateNotificationRuleApi = async (
  id: number,
  data: any,
  module: string
): Promise<NotificationRuleData> => {
  const response = await api.put(`/notificationrule/${module}/${id}/`, data);
  return response.data;
};

// PATCH
export const patchNotificationRuleApi = async (
  id: number,
  data: any,
  module: string
): Promise<NotificationRuleData> => {
  const response = await api.patch(`/notificationrule/${module}/${id}/`, data);
  return response.data;
};

// DELETE
export const deleteNotificationRuleApi = async (
  id: number,
  module: string
): Promise<void> => {
  await api.delete(`/notificationrule/${module}/${id}/`);
};
