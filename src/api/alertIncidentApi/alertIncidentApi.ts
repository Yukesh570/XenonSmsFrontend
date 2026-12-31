import api from "../../api/axiosInstance";
import type { NotificationSeverity } from "../notificationEventTypeApi/notificationEventTypeApi";

export type IncidentStatus =
  | "OPEN"
  | "ACKNOWLEDGED"
  | "RESOLVED"
  | "SUPPRESSED";

export interface AlertIncidentData {
  id?: number;
  eventType?: number | null;
  subject?: string;
  client_name?: string | null;
  vendor_name?: string | null;
  company_name?: string | null;
  sourceKey?: string;
  severity: NotificationSeverity;
  status: IncidentStatus;
  title?: string;
  message?: string;
  payload?: Record<string, any>;
  firstSeenAt?: string;
  lastSeenAt?: string;
  occurrenceCount?: number;
  notificationCycle?: number;
  acknowledgedBy?: number | string | null;
  acknowledgedAt?: string | null;
  resolvedBy?: number | string | null;
  resolvedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
  isSeen?: boolean;
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface AlertBellResponse {
  count: number;
  openCount: number;
  unseenCount: number;
  results: AlertIncidentData[];
}

// GET active ALERT incidents for the top-bar Alert Bell
export const getAlertBellApi = async (): Promise<AlertBellResponse> => {
  const response = await api.get(`/alertincident/bell/`);
  return response.data;
};

// POST mark active ALERT incidents as seen for the current user
export const markAlertBellSeenApi = async (
  incidentIds?: number[]
): Promise<{ marked: number; unseenCount: number }> => {
  const response = await api.post(`/alertincident/bell/mark-seen/`, {
    incidentIds: incidentIds || [],
  });
  return response.data;
};

// GET (read-only, system generated)
export const getAlertIncidentsApi = async (
  module: string,
  page: number = 1,
  pageSize: number = 10,
  searchParams?: Record<string, any>
): Promise<PaginatedResponse<AlertIncidentData>> => {
  const params: any = {
    page: page,
    page_size: pageSize,
    ...searchParams,
  };
  const response = await api.get(`/alertincident/${module}/`, { params });
  return response.data;
};

// GET single
export const getAlertIncidentApi = async (
  id: number,
  module: string
): Promise<AlertIncidentData> => {
  const response = await api.get(`/alertincident/${module}/${id}/`);
  return response.data;
};

// PATCH custom action -> acknowledge
export const acknowledgeAlertIncidentApi = async (
  id: number,
  module: string
): Promise<AlertIncidentData> => {
  const response = await api.patch(
    `/alertincident/acknowledge/${module}/${id}/`,
    {}
  );
  return response.data;
};

// PATCH custom action -> resolve
export const resolveAlertIncidentApi = async (
  id: number,
  module: string
): Promise<AlertIncidentData> => {
  const response = await api.patch(
    `/alertincident/resolve/${module}/${id}/`,
    {}
  );
  return response.data;
};
