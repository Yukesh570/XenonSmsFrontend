import api from "../../api/axiosInstance";
import type { NotificationChannel } from "../notificationRuleApi/notificationRuleApi";

export type DeliveryReason = "OPEN" | "REPEAT" | "ESCALATION" | "RESOLVED";

export type DeliveryStatus =
  | "QUEUED"
  | "PROCESSING"
  | "SENT"
  | "DELIVERED"
  | "FAILED"
  | "SKIPPED";

export interface NotificationDeliveryData {
  id?: number;
  incident?: number | null;
  incident_title?: string;
  recipientKey?: string;
  channel: NotificationChannel;
  notificationCycle?: number;
  deliveryReason?: DeliveryReason;
  status: DeliveryStatus;
  attemptCount?: number;
  queuedAt?: string | null;
  sentAt?: string | null;
  deliveredAt?: string | null;
  failedAt?: string | null;
  nextRetryAt?: string | null;
  providerMessageId?: string | null;
  errorMessage?: string | null;
  updatedAt?: string;
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

// GET (read-only)
export const getNotificationDeliveriesApi = async (
  module: string,
  page: number = 1,
  pageSize: number = 10,
  searchParams?: Record<string, any>
): Promise<PaginatedResponse<NotificationDeliveryData>> => {
  const params: any = {
    page: page,
    page_size: pageSize,
    ...searchParams,
  };
  const response = await api.get(`/notificationdelivery/${module}/`, { params });
  return response.data;
};

// GET single
export const getNotificationDeliveryApi = async (
  id: number,
  module: string
): Promise<NotificationDeliveryData> => {
  const response = await api.get(`/notificationdelivery/${module}/${id}/`);
  return response.data;
};

// PATCH custom action -> retry
export const retryNotificationDeliveryApi = async (
  id: number,
  module: string
): Promise<NotificationDeliveryData> => {
  const response = await api.patch(
    `/notificationdelivery/retry/${module}/${id}/`,
    {}
  );
  return response.data;
};
