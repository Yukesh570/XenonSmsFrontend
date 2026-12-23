import api from "../axiosInstance";

export interface ClientConnectionLogData {
  id: number;
  client: number | null;
  clientName: string | null;
  clientUsername: string | null;
  companyName: string | null;
  systemId: string;
  bindType: string;
  remoteIp: string;
  remoteHost: string | null;
  remotePort: number | null;
  instanceId: string | null;
  sessionId: string | null;
  outcome: "SUCCESS" | "FAILED";
  failureCode: string;
  failureReason: string;
  smppStatus: string;
  attemptCount: number;
  createdAt: string;
  lastAttemptAt: string;
}

export interface PaginatedConnectionLogResponse {
  count: number;
  next: string | null;
  previous: string | null;
  results: ClientConnectionLogData[];
}

export const getClientConnectionLogsApi = async (
  page: number = 1,
  pageSize: number = 50,
  searchParams?: Record<string, any>
): Promise<PaginatedConnectionLogResponse> => {
  const params: Record<string, any> = {
    page,
    page_size: pageSize,
    ...searchParams,
  };
  const response = await api.get("/clientConnectionLog/", { params });
  return response.data;
};
