import api from "../axiosInstance";

export type GovernedEntityType =
  | "SENDER_AUTH_POLICY"
  | "SENDER_AUTH_RULE"
  | "SENDER_TRANSLATION_POLICY"
  | "SENDER_TRANSLATION_RULE"
  | "SENDER_REPLACEMENT_LIST"
  | "SENDER_POOL"
  | "MESSAGE_FILTER_POLICY"
  | "MESSAGE_FILTER_RULE"
  | "MESSAGE_TEXT_LIST"
  | "VENDOR_TRANSFORM_POLICY"
  | "VENDOR_COMPATIBILITY_PROFILE"
  | "VENDOR_TRANSFORM_RULE";

export const GOVERNED_ENTITY_OPTIONS: { value: GovernedEntityType; label: string }[] = [
  { value: "SENDER_AUTH_POLICY", label: "Sender Authorization Policy" },
  { value: "SENDER_AUTH_RULE", label: "Sender Authorization Rule" },
  { value: "SENDER_TRANSLATION_POLICY", label: "Sender Translation Policy" },
  { value: "SENDER_TRANSLATION_RULE", label: "Sender Translation Rule" },
  { value: "SENDER_REPLACEMENT_LIST", label: "Sender Replacement List" },
  { value: "SENDER_POOL", label: "Approved Sender Pool" },
  { value: "MESSAGE_FILTER_POLICY", label: "Message Filter Policy" },
  { value: "MESSAGE_FILTER_RULE", label: "Message Filter Rule" },
  { value: "MESSAGE_TEXT_LIST", label: "Message Text Replacement List" },
  { value: "VENDOR_TRANSFORM_POLICY", label: "Vendor Transform Policy" },
  { value: "VENDOR_COMPATIBILITY_PROFILE", label: "Vendor Compatibility Profile" },
  { value: "VENDOR_TRANSFORM_RULE", label: "Vendor Transform Rule" },
];

export type RiskLevel = "LOW" | "HIGH";

export interface GovernancePolicyDto {
  id?: number;
  clientScope: number | null;
  clientScope__name?: string | null;
  enforcementMode: "DISABLED" | "ADVISORY" | "ENFORCED";
  approvalMatrix: Record<string, any>;
  allowedRoles: Record<string, string[]>;
  separationOfDuties: boolean;
  emergencyPermissions: Record<string, any>;
  bulkMaxRows: number;
  bulkMaxFileSizeMb: number;
  bulkAllowPartialDefault: boolean;
  auditRetentionDays: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface GovernanceApprovalDto {
  id: number;
  request: number;
  approver?: number | null;
  approver__username?: string | null;
  approverRole: string;
  stageNo: number;
  decision: "APPROVED" | "REJECTED";
  reason: string;
  approvedHash: string;
  approvalTime: string;
}

export interface GovernanceChangeRequestDto {
  id: number;
  entityType: GovernedEntityType;
  entityTypeDisplay?: string;
  entityId: string;
  ruleName?: string;
  clientScope?: number | null;
  clientScope__name?: string | null;
  action: string;
  requester?: number | null;
  requester__username?: string | null;
  requester__userType?: string | null;
  proposedPayload: Record<string, any>;
  beforeSnapshot?: Record<string, any> | null;
  diffSummary: {
    added?: Record<string, any>;
    removed?: Record<string, any>;
    changed?: Record<string, { before: any; after: any }>;
    changedFields?: string[];
  };
  baseVersion?: number | null;
  baseVersionNo: number;
  contentHash: string;
  riskLevel: RiskLevel;
  riskReasons: string[];
  requiredApprovals: number;
  approvedCount: number;
  status: string;
  scheduledAt?: string | null;
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
  incidentId?: string;
  comments?: string;
  rejectionReason?: string;
  resultingVersion?: number | null;
  rollbackTargetVersion?: number | null;
  approvals: GovernanceApprovalDto[];
  submittedAt?: string | null;
  approvedAt?: string | null;
  activatedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GovernedRuleVersionDto {
  id: number;
  entityType: GovernedEntityType;
  stableEntityId: string;
  clientScope?: number | null;
  clientScope__name?: string | null;
  versionNo: number;
  immutableSnapshot: Record<string, any>;
  snapshotHash: string;
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
  predecessorVersion?: number | null;
  clonedFromVersion?: number | null;
  isRollback: boolean;
  rolledBackFromVersion?: number | null;
  approvedBy__username?: string | null;
  activatedBy__username?: string | null;
  activatedAt?: string | null;
  createdAt: string;
}

export interface GovernanceRuleHistoryResponse {
  entityType: string;
  entityId: string;
  activePointer: {
    id: number;
    activeVersion: number;
    activeVersionNo: number;
    activeSnapshotHash: string;
    generation: number;
    status: string;
    updatedAt: string;
  } | null;
  versions: GovernedRuleVersionDto[];
  comparison: {
    fromVersion: number;
    toVersion: number;
    diff: {
      added?: Record<string, any>;
      removed?: Record<string, any>;
      changed?: Record<string, { before: any; after: any }>;
      changedFields?: string[];
    };
  } | null;
}

export interface BulkImportJobDto {
  id: number;
  entityType: GovernedEntityType;
  clientScope?: number | null;
  clientScope__name?: string | null;
  uploadedFileName: string;
  uploadedFileHash: string;
  diffHash: string;
  fileSizeBytes: number;
  uploader__username?: string | null;
  status: string;
  executionMode: "ALL_OR_NOTHING" | "PARTIAL";
  dryRunSummary: Record<string, any>;
  rowCount: number;
  validRowCount: number;
  errorRowCount: number;
  riskLevel: RiskLevel;
  changeRequest?: number | null;
  changeRequestStatus?: string | null;
  appliedBy__username?: string | null;
  appliedAt?: string | null;
  createdAt: string;
}

export interface BulkImportRowDto {
  id: number;
  rowNo: number;
  rawData: Record<string, any>;
  parsedData: Record<string, any>;
  validationErrors: string[];
  diffType: "CREATE" | "UPDATE" | "DEACTIVATE" | "NO_CHANGE" | "ERROR";
  targetEntityId: string;
  baseVersionNo: number;
  applyStatus: string;
  applyError: string;
}

export interface GovernanceAuditEventDto {
  id: number;
  eventId: string;
  actorUsername: string;
  actorRole: string;
  sourceIP?: string | null;
  action: string;
  entityType: string;
  targetId: string;
  clientScope?: number | null;
  clientScope__name?: string | null;
  oldHash: string;
  newHash: string;
  redactedDiff: Record<string, any>;
  decision: string;
  reason: string;
  correlationId: string;
  timestamp: string;
}

export interface GovernanceAnalyticsDto {
  windowDays: number;
  clientScope: number | null;
  generatedAt: string;
  governance: {
    pendingApprovalTotal: number;
    requestsByStatus: Record<string, number>;
    requestsByRisk: Record<string, number>;
    activationsSucceeded: number;
    versionConflicts: number;
    tamperDetections: number;
    unauthorizedAttempts: number;
    emergencyDisables: number;
    activePointersByEntity: Record<string, number>;
  };
  bulkOperations: {
    totalJobs: number;
    totalRows: number;
    validRows: number;
    errorRows: number;
  };
  senderAuthorization: {
    rejectedAuditTotal: number;
    topRejectionReasons: { reasonCode: string; count: number }[];
  };
  vendorTransformation: {
    tracesSampled: number;
    exclusionTotal: number;
    topExcludedVendors: { vendor: string; count: number }[];
    topExclusionReasons: { reason: string; count: number }[];
    topAppliedRuleIds: { ruleId: string; count: number }[];
    latencyUs: { p50: number; p95: number; p99: number };
  };
  cacheAndRuntime: {
    redisAvailable: boolean;
    counters: Record<string, number>;
    clientGenerations: Record<string, number>;
  };
}

// --- Policies ---
export const getGovernancePoliciesApi = async (
  client?: number | "global"
): Promise<GovernancePolicyDto[]> => {
  const params = client !== undefined ? { client } : {};
  const res = await api.get("/api/governance/policies/", { params });
  return Array.isArray(res.data) ? res.data : res.data.results || [];
};

export const createGovernancePolicyApi = async (data: Partial<GovernancePolicyDto>) => {
  const res = await api.post("/api/governance/policies/", data);
  return res.data;
};

export const updateGovernancePolicyApi = async (
  id: number,
  data: Partial<GovernancePolicyDto>
) => {
  const res = await api.patch(`/api/governance/policies/${id}/`, data);
  return res.data;
};

// --- Change Requests ---
export const getGovernanceChangeRequestsApi = async (params?: Record<string, any>) => {
  const res = await api.get("/api/governance/change-requests/", { params });
  return res.data as { count: number; results: GovernanceChangeRequestDto[] };
};

export const createGovernanceChangeRequestApi = async (data: Record<string, any>) => {
  const res = await api.post("/api/governance/change-requests/", data);
  return res.data as GovernanceChangeRequestDto;
};

export const submitGovernanceChangeRequestApi = async (id: number) => {
  const res = await api.post(`/api/governance/change-requests/${id}/submit/`);
  return res.data as GovernanceChangeRequestDto;
};

export const approveGovernanceChangeRequestApi = async (id: number, reason = "") => {
  const res = await api.post(`/api/governance/change-requests/${id}/approve/`, { reason });
  return res.data as GovernanceChangeRequestDto;
};

export const rejectGovernanceChangeRequestApi = async (id: number, reason: string) => {
  const res = await api.post(`/api/governance/change-requests/${id}/reject/`, { reason });
  return res.data as GovernanceChangeRequestDto;
};

export const cancelGovernanceChangeRequestApi = async (id: number, reason = "") => {
  const res = await api.post(`/api/governance/change-requests/${id}/cancel/`, { reason });
  return res.data as GovernanceChangeRequestDto;
};

export const activateGovernanceChangeRequestApi = async (id: number) => {
  const res = await api.post(`/api/governance/change-requests/${id}/activate/`);
  return res.data;
};

export const rollbackGovernanceChangeRequestApi = async (
  id: number,
  data?: { targetVersionId?: number; comments?: string; autoSubmit?: boolean }
) => {
  const res = await api.post(`/api/governance/change-requests/${id}/rollback/`, data || {});
  return res.data as GovernanceChangeRequestDto;
};

export const emergencyDisableGovernanceEntityApi = async (data: {
  entityType: GovernedEntityType;
  entityId: string;
  incidentId: string;
  reason: string;
}) => {
  const res = await api.post("/api/governance/emergency-disable/", data);
  return res.data;
};

// --- History, Audit & Analytics ---
export interface GovernedRuleVersionListDto {
  id: number;
  entityType: GovernedEntityType;
  entityTypeDisplay?: string;
  stableEntityId: string;
  ruleName?: string;
  totalRevisions?: number;
  clientScope?: number | null;
  clientScope__name?: string | null;
  versionNo: number;
  immutableSnapshot: Record<string, any>;
  snapshotHash: string;
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
  isRollback: boolean;
  approvedBy?: number | null;
  approvedBy__username?: string | null;
  activatedBy?: number | null;
  activatedBy__username?: string | null;
  activatedAt?: string | null;
  createdAt: string;
}

export const getGovernanceRuleVersionsListApi = async (params?: Record<string, any>) => {
  const res = await api.get("/api/governance/rule-history/", { params });
  return res.data as { count: number; results: GovernedRuleVersionListDto[] };
};

export const getGovernanceRuleHistoryApi = async (
  entityType: string,
  entityId: string,
  params?: { fromVersion?: number; toVersion?: number }
): Promise<GovernanceRuleHistoryResponse> => {
  const res = await api.get(`/api/governance/rule-history/${entityType}/${entityId}/`, {
    params,
  });
  return res.data;
};

export const getGovernanceAuditEventsApi = async (params?: Record<string, any>) => {
  const res = await api.get("/api/governance/audit-events/", { params });
  return res.data as { count: number; results: GovernanceAuditEventDto[] };
};

export const getGovernanceAnalyticsApi = async (params?: {
  client?: number;
  days?: number;
}): Promise<GovernanceAnalyticsDto> => {
  const res = await api.get("/api/governance/analytics/", { params });
  return res.data;
};

// --- Bulk CSV ---
export const downloadBulkCsvTemplateApi = async (
  entityType: GovernedEntityType,
  options?: { targetEntity?: string; client?: number }
) => {
  const res = await api.get("/api/governance/bulk-imports/template/", {
    params: {
      entityType,
      ...(options?.targetEntity ? { targetEntity: options.targetEntity } : {}),
      ...(options?.client ? { client: options.client } : {}),
    },
    responseType: "blob",
  });
  return res.data as Blob;
};

export const exportBulkCanonicalCsvApi = async (
  entityType: GovernedEntityType,
  client?: number,
  targetEntity?: string
) => {
  const res = await api.get("/api/governance/bulk-imports/export/", {
    params: {
      entityType,
      ...(client ? { client } : {}),
      ...(targetEntity ? { targetEntity } : {}),
    },
    responseType: "blob",
  });
  return res.data as Blob;
};

export const getBulkImportJobsApi = async (params?: Record<string, any>) => {
  const res = await api.get("/api/governance/bulk-imports/", { params });
  return res.data as { count: number; results: BulkImportJobDto[] };
};

export const getBulkImportJobDetailApi = async (id: number, params?: Record<string, any>) => {
  const res = await api.get(`/api/governance/bulk-imports/${id}/`, { params });
  return res.data as {
    job: BulkImportJobDto;
    rows: { count: number; results: BulkImportRowDto[] };
  };
};

export const uploadBulkImportCsvApi = async (formData: FormData): Promise<BulkImportJobDto> => {
  const res = await api.post("/api/governance/bulk-imports/", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return res.data;
};

export const submitBulkImportJobApi = async (id: number, comments = "") => {
  const res = await api.post(`/api/governance/bulk-imports/${id}/submit/`, { comments });
  return res.data as BulkImportJobDto;
};

export const applyBulkImportJobApi = async (id: number) => {
  const res = await api.post(`/api/governance/bulk-imports/${id}/apply/`);
  return res.data as BulkImportJobDto;
};

export const downloadBulkErrorsCsvApi = async (id: number) => {
  const res = await api.get(`/api/governance/bulk-imports/${id}/errors-export/`, {
    responseType: "blob",
  });
  return res.data as Blob;
};
