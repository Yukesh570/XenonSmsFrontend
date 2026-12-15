import api from "../axiosInstance";

export interface SessionOverviewData {
  totalUsers: number;
  activeUsers: number;
  disabledUsers: number;
  onlineUsers: number | null;
  activeSessions: number;
  multiSessionUsers: number;
  todaySuccessfulLogins: number;
  failedLogins24h: number;
  recentRevocations24h: number;
  redisHealthy: boolean;
  generatedAt: string;
}

export interface AdminSessionRecord {
  id: string;
  userId: number;
  username: string;
  fullName: string;
  email: string;
  role: string;
  userActive: boolean;
  deviceClass: "DESKTOP" | "MOBILE" | "TABLET" | "API" | "UNKNOWN";
  os: string;
  browser: string;
  maskedIp: string;
  ipAddress?: string;
  geoCountry: string;
  geoCountryCode: string;
  geoCity: string;
  geoSource: string;
  approximateLocation: string;
  createdAt: string | null;
  lastActivityAt: string | null;
  lastHeartbeatAt: string | null;
  expiresAt: string | null;
  logoutAt: string | null;
  revokedAt: string | null;
  revokedBy: string | null;
  revokeReason: string;
  dbStatus: string;
  status: "ONLINE" | "IDLE" | "OFFLINE" | "EXPIRED" | "LOGGED_OUT" | "REVOKED" | "UNKNOWN";
  isCurrentSession: boolean;
}

export interface SessionAuditRecord {
  id: number;
  eventType: string;
  userId: number | null;
  username: string;
  role: string;
  sessionId: string | null;
  maskedIp: string;
  ipAddress?: string;
  deviceClass: string;
  os: string;
  browser: string;
  geoCountry: string;
  geoCountryCode?: string;
  geoCity: string;
  approximateLocation: string;
  outcome: "SUCCESS" | "FAILED" | "IDEMPOTENT";
  actor: string | null;
  reason: string;
  correlationId: string;
  metadata: Record<string, any>;
  createdAt: string | null;
}

export interface AdminActiveSessionsResponse {
  count: number;
  page: number;
  pageSize: number;
  redisHealthy: boolean;
  results: AdminSessionRecord[];
}

export interface AdminSessionHistoryResponse {
  count: number;
  page: number;
  pageSize: number;
  results: SessionAuditRecord[];
}

export interface AdminUserSessionsDetailResponse {
  profile: {
    id: number;
    username: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    role: string;
    isActive: boolean;
    twoFactorEnabled: boolean;
    lastLogin: string | null;
    dateJoined: string | null;
  };
  activeSessions: AdminSessionRecord[];
  loginHistory: SessionAuditRecord[];
  securityActivity: SessionAuditRecord[];
  redisHealthy: boolean;
}

const cleanQueryParams = (
  params: Record<string, string | number | boolean | undefined> = {}
): Record<string, string | number | boolean> => {
  const cleanParams: Record<string, string | number | boolean> = {};
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== "") {
      cleanParams[k] = v;
    }
  });
  return cleanParams;
};

export const getAdminSessionOverviewApi = async (): Promise<SessionOverviewData> => {
  const res = await api.get("/admin/sessions/overview/");
  return res.data;
};

export const getAdminActiveSessionsApi = async (
  params: Record<string, string | number | boolean | undefined> = {}
): Promise<AdminActiveSessionsResponse> => {
  const res = await api.get("/admin/sessions/active/", { params: cleanQueryParams(params) });
  return res.data;
};

export const getAdminSessionHistoryApi = async (
  params: Record<string, string | number | undefined> = {}
): Promise<AdminSessionHistoryResponse> => {
  const res = await api.get("/admin/sessions/history/", { params: cleanQueryParams(params) });
  return res.data;
};

export const getAdminUserSessionsDetailApi = async (
  userId: number
): Promise<AdminUserSessionsDetailResponse> => {
  const res = await api.get(`/admin/users/${userId}/sessions/`);
  return res.data;
};

export const getAdminUserLoginHistoryApi = async (
  userId: number,
  params: Record<string, string | number | undefined> = {}
): Promise<AdminSessionHistoryResponse> => {
  const res = await api.get(`/admin/users/${userId}/login-history/`, {
    params: cleanQueryParams(params),
  });
  return res.data;
};

export const getAdminUserSecurityActivityApi = async (
  userId: number,
  params: Record<string, string | number | undefined> = {}
): Promise<AdminSessionHistoryResponse> => {
  const res = await api.get(`/admin/users/${userId}/security-activity/`, {
    params: cleanQueryParams(params),
  });
  return res.data;
};

export const revokeAdminSessionApi = async (
  sessionId: string,
  payload: { reason?: string; confirmSelf?: boolean } = {}
): Promise<{ sessionId: string; alreadyRevoked: boolean; status: string; correlationId: string }> => {
  const res = await api.post(`/admin/sessions/${sessionId}/revoke/`, payload);
  return res.data;
};

export const revokeAllUserSessionsApi = async (
  userId: number,
  payload: { reason?: string; confirmSelf?: boolean } = {}
): Promise<{ userId: number; username: string; revokedCount: number; correlationId: string }> => {
  const res = await api.post(`/admin/users/${userId}/revoke-all/`, payload);
  return res.data;
};

export const revokeBulkSessionsApi = async (payload: {
  sessionIds?: string[];
  userIds?: number[];
  reason?: string;
  confirmSelf?: boolean;
}): Promise<{
  revokedSessions: number;
  alreadyRevoked: number;
  affectedUsers: number;
  correlationId: string;
}> => {
  const res = await api.post("/admin/sessions/revoke-bulk/", payload);
  return res.data;
};

export const sendSessionHeartbeatApi = async (): Promise<void> => {
  await api.post("/sessions/heartbeat/", {});
};

export const getCurrentSessionApi = async (): Promise<AdminSessionRecord | { sessionId: null; legacyToken: true }> => {
  const res = await api.get("/sessions/current/");
  return res.data;
};
