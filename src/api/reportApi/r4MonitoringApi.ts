import api from "../axiosInstance";

// Workstream B R4.1 (Monitoring). All four endpoints below are read-only --
// nothing here ever writes to a message, financial, or evidence table.

export interface CollectorStatusEntry {
  status?: string; // "ok" | "failed"
  last_success?: string;
  last_failure?: string;
  error?: string;
  generation_ms?: string;
}

export interface ConsumerGroupStreamHealth {
  status: string; // HEALTHY | DEGRADED | STALLED | IDLE | UNKNOWN | MONITORING_UNAVAILABLE
  detail?: string;
  pending?: number | null;
  lag?: number | null;
  entries_read?: number | null;
  oldest_pending_age_s?: number | null;
  last_generated_id?: string | null;
  last_delivered_id?: string | null;
}

export interface ConsumerGroupHealthPayload {
  generated_at: string;
  streams: Record<string, ConsumerGroupStreamHealth>;
  generation_ms?: number;
}

export interface DeadLetterHealthPayload {
  generated_at: string;
  retained_count: number;
  last_observed_id: string | null;
  newly_visible_entries: number | null;
  continuity_ok: boolean | null;
}

export interface ReliabilityOverviewResponse {
  collector_status: Record<string, CollectorStatusEntry> | null;
  consumer_group_health: ConsumerGroupHealthPayload | null;
  dead_letter_health: DeadLetterHealthPayload | null;
}

export const getReliabilityOverviewApi = async (): Promise<ReliabilityOverviewResponse> => {
  const response = await api.get(`/server/reliability_overview/`);
  return response.data;
};

export interface PagedResult<T> {
  page: number;
  page_size: number;
  total: number;
  results: T[];
}

export type EvidenceSource =
  | "unmatched_resp"
  | "unmatched_dlr"
  | "protocol_conflict"
  | "dlr_conflict"
  | "deadletter_inbound";

export const getReliabilityEvidenceApi = async (
  source: EvidenceSource,
  page: number = 1,
  pageSize: number = 25,
  status?: string,
): Promise<PagedResult<any>> => {
  const params: Record<string, any> = { source, page, page_size: pageSize };
  if (status) params.status = status;
  const response = await api.get(`/reliabilityEvidenceCenter/`, { params });
  return response.data;
};

export const getFinancialReviewApi = async (
  page: number = 1,
  pageSize: number = 25,
  status: string = "FINANCIAL_REVIEW_PENDING",
): Promise<PagedResult<any> & { status_filter: string }> => {
  const response = await api.get(`/financialReviewCenter/`, {
    params: { page, page_size: pageSize, status },
  });
  return response.data;
};

export interface MessageLifecycleResponse {
  message: Record<string, any>;
  // F-R4.1-11: true when the requesting role has no Financial Review Center
  // access -- terminal_failures is then redacted to [] server-side.
  financial_review_restricted: boolean;
  parts: any[];
  attempts: any[];
  dlr_events: any[];
  protocol_outcome_conflicts: any[];
  dlr_conflicts: any[];
  terminal_failures: any[];
}

export const getMessageLifecycleApi = async (
  messageRef: string,
): Promise<MessageLifecycleResponse> => {
  const response = await api.get(
    `/messageLifecycleExplorer/${encodeURIComponent(messageRef)}/`,
  );
  return response.data;
};

// Workstream B R4.2 (Critical-alert detection). Reads AlertEvent directly --
// an open incident stays visible here even if its own Notification/
// WebSocket delivery failed.
export interface OperationalAlertRow {
  id: number;
  event_type: string;
  category: string;
  severity: "WARNING" | "CRITICAL";
  subject_ref: string;
  message: string;
  status: "OPEN" | "ACKNOWLEDGED" | "INVESTIGATING" | "RESOLVED";
  first_detected_at: string;
  last_detected_at: string;
  occurrence_count: number;
  resolved_at: string | null;
  // true when this row's detail was redacted because the viewer has no
  // Financial Review Center access (same boundary as message_lifecycle's
  // terminal_failures redaction).
  financial_review_restricted: boolean;
  assigned_to_id: number | null;
  assigned_to_username: string | null;
}

export const getOperationalAlertsApi = async (
  page: number = 1,
  pageSize: number = 25,
  status?: string,
  severity?: string,
): Promise<PagedResult<OperationalAlertRow> & { status_filter: string; severity_filter: string }> => {
  const params: Record<string, any> = { page, page_size: pageSize };
  if (status) params.status = status;
  if (severity) params.severity = severity;
  const response = await api.get(`/operationalAlerts/`, { params });
  return response.data;
};

// Workstream B R4.3 (acknowledgment + ownership). Scoped deliberately --
// no investigation notes as a separate feature, no escalation timers, no
// role-based/email routing, no manual resolution (status only ever moves
// OPEN->ACKNOWLEDGED here; RESOLVED stays exclusively automatic).

export interface AssignableUser {
  id: number;
  username: string;
}

export const getAssignableUsersApi = async (): Promise<{ results: AssignableUser[] }> => {
  const response = await api.get(`/operationalAlerts/assignable_users/`);
  return response.data;
};

export interface AlertAcknowledgmentRow {
  id: number;
  acknowledged_by: string | null;
  acknowledged_at: string;
  note: string;
}

export const getAlertAcknowledgmentsApi = async (
  alertId: number,
): Promise<{ results: AlertAcknowledgmentRow[] }> => {
  const response = await api.get(`/operationalAlerts/${alertId}/acknowledgments/`);
  return response.data;
};

export const acknowledgeAlertApi = async (
  alertId: number,
  data: { note?: string; assign_to?: number },
): Promise<{ id: number; status: string; assigned_to_id: number; assigned_to_username: string }> => {
  const response = await api.post(`/operationalAlerts/${alertId}/acknowledge/`, data);
  return response.data;
};

// Queue Health (Module A, 2026-12-23). Read-only: the overview is the summary
// the backend collector publishes each minute; the vendor drill-down runs a
// bounded query for one vendor.
export type QueueHealthLevel = "HEALTHY" | "WARNING" | "CRITICAL";

export interface QueueHealthVendor {
  vendor_id: number;
  name: string;
  bind_status: string | null;
  queued: number;
  in_dispatch: number;
  gateway_queue: number | null;
  oldest_wait_seconds: number;
  expiring_10m: number;
  expiring_30m: number;
  expiring_60m: number;
  expiring_30m_pct: number;
  expiring_60m_pct: number;
  overdue: number;
  overdue_stuck: number;
  configured_tps: number;
  actual_tps: number;
  actual_tps_15m: number;
  available_tps: number | null;
  utilisation_pct: number | null;
  utilisation_15m_pct: number | null;
  drain_seconds: number | null;
  drain_basis: string;
  drain_at_configured_seconds: number | null;
  dispatch_delay_seconds: number | null;
  growing: boolean;
  offline_seconds: number | null;
  health: QueueHealthLevel;
  alerts: { event_type: string; severity: string }[];
}

export interface QueueHealthSummary {
  generated_at: string;
  generation_ms: number;
  query_ms: number;
  validity_hours: number;
  thresholds: Record<string, number>;
  platform: {
    health: QueueHealthLevel;
    queued: number;
    in_dispatch: number;
    gateway_queue: number;
    oldest_wait_seconds: number;
    expiring_10m: number;
    expiring_30m: number;
    expiring_60m: number;
    overdue: number;
    overdue_stuck: number;
    actual_tps: number;
    vendors: number;
    vendors_by_health: Record<QueueHealthLevel, number>;
    open_alerts: number;
  };
  resources: {
    redis: {
      used_bytes: number;
      limit_bytes: number | null;
      limit_basis: string | null;
      memory_pct: number | null;
      evicted_keys: number;
      ping_ms: number;
    } | null;
    server: {
      cpu_pct: number | null;
      ram_pct: number | null;
      disk_pct: number | null;
      db_connections: number | null;
      db_max_connections: number | null;
      db_size: string | null;
      celery_nodes: number | null;
      celery_pending_tasks: number | null;
    } | null;
    gateway: {
      status: string | null;
      fd_used_pct: number | null;
      infra_gate_state: string | null;
      generated_at: string | null;
    } | null;
  };
  vendors: QueueHealthVendor[];
}

export interface QueueHealthResponse {
  summary: QueueHealthSummary | null;
  age_seconds: number | null;
  stale: boolean;
  collector: Record<string, string> | null;
  error?: string;
}

export interface QueueHealthVendorDetail {
  vendor_id: number;
  name: string | null;
  bind_status: string | null;
  generated_at: string;
  age_distribution: { bucket: string; parts: number }[];
  time_to_deadline: { bucket: string; parts: number }[];
  clients: { client_id: number; client: string; queued: number; oldest_wait_seconds: number }[];
  history: { t: number; queued: number; in_dispatch: number; actual_tps: number; oldest_wait_s: number }[];
  alerts: {
    id: number;
    event_type: string;
    severity: string;
    status: string;
    message: string;
    first_detected_at: string;
    last_detected_at: string;
    occurrence_count: number;
    resolved_at: string | null;
  }[];
}

export const getQueueHealthApi = async (): Promise<QueueHealthResponse> => {
  const response = await api.get(`/queueHealth/`);
  return response.data;
};

export const getQueueHealthVendorApi = async (vendorId: number): Promise<QueueHealthVendorDetail> => {
  const response = await api.get(`/queueHealth/vendor/${vendorId}/`);
  return response.data;
};
