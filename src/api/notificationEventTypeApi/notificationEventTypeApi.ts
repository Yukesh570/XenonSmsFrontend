import api from "../../api/axiosInstance";

export type NotificationSeverity =
  | "INFO"
  | "WARNING"
  | "CRITICAL"
  | "EMERGENCY";

export interface NotificationEventTypeData {
  id?: number;
  code: string;
  name: string;
  eventKind?: string;
  category?: string;
  defaultSeverity?: NotificationSeverity;
  titleTemplate?: string;
  messageTemplate?: string;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

// GET
export const getNotificationEventTypesApi = async (
  module: string,
  page: number = 1,
  pageSize: number = 1000,
  searchParams?: Record<string, any>
): Promise<PaginatedResponse<NotificationEventTypeData>> => {
  const params: any = {
    page: page,
    page_size: pageSize,
    ...searchParams,
  };
  const response = await api.get(`/notificationeventtype/${module}/`, {
    params,
  });
  return response.data;
};

// GET single
export const getNotificationEventTypeApi = async (
  id: number,
  module: string
): Promise<NotificationEventTypeData> => {
  const response = await api.get(`/notificationeventtype/${module}/${id}/`);
  return response.data;
};

// POST
export const createNotificationEventTypeApi = async (
  data: NotificationEventTypeData,
  module: string
): Promise<NotificationEventTypeData> => {
  const response = await api.post(`/notificationeventtype/${module}/`, data);
  return response.data;
};

// PUT / PATCH
export const updateNotificationEventTypeApi = async (
  id: number,
  data: Partial<NotificationEventTypeData>,
  module: string
): Promise<NotificationEventTypeData> => {
  const response = await api.patch(`/notificationeventtype/${module}/${id}/`, data);
  return response.data;
};

// DELETE
export const deleteNotificationEventTypeApi = async (
  id: number,
  module: string
): Promise<void> => {
  await api.delete(`/notificationeventtype/${module}/${id}/`);
};
