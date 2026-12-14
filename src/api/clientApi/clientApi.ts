import api from "../../api/axiosInstance";

export interface ClientPolicyData {
  id?: number;
  client_name?: string;
  maxTps?: number;
  maxQueueDepth?: number;
  maxWindowPerSession?: number;
  maxWindowGlobal?: number;
  maxSessions?: number;
  idleTimeoutSec?: number;
  submitTimeoutSec?: number;
  senderIdPolicy?: string;
  isDeleted?: boolean;
}

export interface ClientData {
  id?: number;
  company: number;
  companyName?: string;
  routeGroup?: number;
  routeGroupName?: string;
  customerRateGroup?: number;
  customerRateGroupName?: string;
  name: string;
  status: "ACTIVE" | "TRIAL" | "SUSPENDED";
  bindStatus: "ONLINE" | "OFFLINE";
  route: "DIRECT" | "HIGH QUALITY" | "SIM" | "WHOLESALE" | "FULL" | "SPAM" | "MKT" | "LOCAL_BY_PASS" | "WHATSAPP" | "BULK" | "CASINO" | "SS7" | "PROMO" | "OTP";
  // paymentTerms: "PREPAID" | "POSTPAID" | "NET7" | "NET15" | "NET30";
  paymentTerms: "PREPAID" | "POSTPAID";
  invoicePolicy: "ON_ATTEMPT" | "ON_SUBMIT" | "ON_DELIVERED" | string;
  allowNetting: boolean;
  enableDlr: boolean;
  allowed_channels?: "SMPP" | "HTTP" | "BOTH";
  session: string;
  smppUsername?: string;
  smppPassword?: string;
  hasSmppPassword?: boolean;
  internalNotes?: string;
  createdAt?: string;
  clientPolicy?: ClientPolicyData;
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

// GET
export const getClientsApi = async (
  _module?: string,
  page: number = 1,
  pageSize: number = 10,
  searchParams?: Record<string, any>,
): Promise<PaginatedResponse<ClientData>> => {
  const { dropdown, ...restSearchParams } = searchParams || {};
  const params: any = {
    page: page,
    page_size: pageSize,
    ...(dropdown === false ? {} : dropdown !== undefined ? { dropdown } : pageSize >= 1000 ? { dropdown: "true" } : {}),
    ...restSearchParams,
  };
  const response = await api.get(`/client/`, { params });
  return response.data;
};

// POST
export const createClientApi = async (
  data: any,
  _module?: string,
): Promise<ClientData> => {
  const response = await api.post(`/client/`, data);
  return response.data;
};

// PUT
export const putClientApi = async (
  id: number,
  data: any,
  _module?: string,
): Promise<ClientData> => {
  const response = await api.put(`/client/${id}/`, data);
  return response.data;
};

// PATCH
export const updateClientApi = async (
  id: number,
  data: any,
  _module?: string,
): Promise<ClientData> => {
  const response = await api.patch(`/client/${id}/`, data);
  return response.data;
};

// DELETE
export const deleteClientApi = async (
  id: number,
  _module?: string,
): Promise<void> => {
  await api.delete(`/client/${id}/`);
};

// --- NEW: Generate Credentials API ---
export const generateCredentialsApi = async (companyName?: string, routeType?: string): Promise<{ username: string; password: string }> => {
  const params = new URLSearchParams();
  if (companyName) params.append("company_name", companyName);
  if (routeType) params.append("route_type", routeType);

  const queryString = params.toString();
  const url = queryString ? `/generate-credentials/?${queryString}` : `/generate-credentials/`;
  const response = await api.get(url);
  return response.data;
};

// --- NEW: Send Details Email API ---
export const sendClientDetailsEmailApi = async (data: {
  templateName?: string;
  clientId: number;
}) => {
  const response = await api.post(`/sendMailToClient/`, data);
  return response.data;
};

// --- NEW: Client Rate Overview API ---
export const getClientRateOverViewApi = async (params: {
  client: number;
  routeGroup: string;
  customerRateGroup: string;
}) => {
  const response = await api.get(`/clientRateOverView/`, { params });
  return response.data;
};

// --- NEW: View Client Rates API ---
export interface ClientRateData {
  country_id?: number;
  country_name?: string;
  MCC?: string;
  MNC?: string;
  rate?: number;
}

export const getCustomerRateByClientApi = async (params: {
  client_id: number;
  page?: number;
  page_size?: number;
  [key: string]: any;
}): Promise<PaginatedResponse<ClientRateData>> => {
  const { client_id, page = 1, page_size = 10, ...rest } = params;
  const response = await api.get(`/customerRateByClient/`, {
    params: { client_id, page, page_size, ...rest },
  });
  return response.data;
};

// --- Client HTTP SMS API Keys & Webhook Logs ---
export interface HttpApiKeyData {
  id: number;
  client: number;
  name: string;
  key_prefix: string;
  default_dlr_webhook_url?: string | null;
  is_active: boolean;
  expires_at?: string | null;
  last_used_at?: string | null;
  last_used_ip?: string | null;
  createdAt: string;
}

export interface CreateHttpApiKeyPayload {
  client: number;
  name: string;
  default_dlr_webhook_url?: string | null;
  expires_at?: string | null;
}

export interface CreateHttpApiKeyResponse extends HttpApiKeyData {
  raw_api_key: string;
  webhook_secret: string;
}

export interface HttpDlrLogData {
  id: number;
  message: number;
  message_id?: string;
  client: number;
  client_name?: string;
  webhook_url: string;
  attempt_number: number;
  request_payload?: Record<string, any>;
  response_status_code?: number | null;
  response_body_preview?: string | null;
  latency_ms?: number | null;
  success: boolean;
  error_message?: string | null;
  created_at: string;
}

export const getClientHttpApiKeysApi = async (
  clientId: number,
): Promise<PaginatedResponse<HttpApiKeyData> | HttpApiKeyData[]> => {
  const response = await api.get(`/api/http-api-keys/`, {
    params: { client: clientId, page_size: 100 },
  });
  return response.data;
};

export const createClientHttpApiKeyApi = async (
  data: CreateHttpApiKeyPayload,
): Promise<CreateHttpApiKeyResponse> => {
  const response = await api.post(`/api/http-api-keys/`, data);
  return response.data;
};

export const revokeClientHttpApiKeyApi = async (
  keyId: number,
): Promise<{ status: string; id: number }> => {
  const response = await api.post(`/api/http-api-keys/${keyId}/revoke/`);
  return response.data;
};

export const updateClientHttpApiKeyApi = async (
  keyId: number,
  data: { name?: string; default_dlr_webhook_url?: string | null },
): Promise<HttpApiKeyData> => {
  const response = await api.patch(`/api/http-api-keys/${keyId}/`, data);
  return response.data;
};

export const deleteClientHttpApiKeyApi = async (keyId: number): Promise<void> => {
  await api.delete(`/api/http-api-keys/${keyId}/`);
};

export const getHttpDlrLogsApi = async (params: {
  client?: number;
  message_id?: string;
  success?: string;
  page?: number;
  page_size?: number;
}): Promise<PaginatedResponse<HttpDlrLogData> | HttpDlrLogData[]> => {
  const response = await api.get(`/api/http-dlr-logs/`, { params });
  return response.data;
};