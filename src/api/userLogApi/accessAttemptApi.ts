import api from "../axiosInstance";

export interface AccessAttemptItem {
  id: number;
  attempt_time: string;
  ip_address: string | null;
  user_agent: string;
  username: string | null;
  path_info: string;
  failures_since_start: number;
  failure_limit: number;
  is_locked: boolean;
  remaining_attempts: number;
}

export interface PaginatedAccessAttempts {
  count: number;
  next: string | null;
  previous: string | null;
  results: AccessAttemptItem[];
}

export const getAccessAttemptsApi = async (
  page = 1,
  pageSize = 50,
  params: Record<string, any> = {}
): Promise<PaginatedAccessAttempts> => {
  const response = await api.get("/accessAttempts/", {
    params: {
      page,
      page_size: pageSize,
      ...params,
    },
  });
  return response.data;
};

export const deleteAccessAttemptApi = async (id: number): Promise<any> => {
  const response = await api.delete(`/accessAttempts/${id}/`);
  return response.data;
};

export const unlockAccessAttemptsApi = async (payload: {
  id?: number;
  username?: string;
  ip_address?: string;
  clear_all?: boolean;
}): Promise<any> => {
  const response = await api.post("/accessAttempts/unlock/", payload);
  return response.data;
};

export const formatUserAgent = (ua?: string | null): string => {
  if (!ua || !ua.trim()) return "-";
  const s = ua.trim();

  let browser = "";
  if (/Edg\//i.test(s)) browser = "Edge";
  else if (/OPR\/|Opera/i.test(s)) browser = "Opera";
  else if (/Chrome\//i.test(s) && !/Chromium/i.test(s)) browser = "Chrome";
  else if (/Firefox\//i.test(s)) browser = "Firefox";
  else if (/Safari\//i.test(s) && !/Chrome/i.test(s)) browser = "Safari";
  else if (/curl\//i.test(s)) browser = "curl";
  else if (/Postman/i.test(s)) browser = "Postman";
  else if (/python-requests|python-urllib/i.test(s)) browser = "Python";

  let os = "";
  if (/iPhone|iPad|iPod/i.test(s)) os = "iOS";
  else if (/Android/i.test(s)) os = "Android";
  else if (/Macintosh|Mac OS X/i.test(s)) os = "macOS";
  else if (/Windows/i.test(s)) os = "Windows";
  else if (/Linux/i.test(s)) os = "Linux";

  if (browser && os) return `${browser} · ${os}`;
  if (browser) return browser;
  if (os) return os;
  return s;
};
