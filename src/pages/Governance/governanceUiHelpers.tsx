import React from "react";
import {
  GOVERNED_ENTITY_OPTIONS,
  type RiskLevel,
} from "../../api/governanceApi/governanceApi";
import { formatDateTime as appFormatDateTime } from "../../helper/dateFormatter";

export const ENTITY_LABEL_MAP: Record<string, string> = Object.fromEntries(
  GOVERNED_ENTITY_OPTIONS.map((o) => [o.value, o.label])
);

export const getEntityLabel = (entityType: string): string =>
  ENTITY_LABEL_MAP[entityType] || entityType;

export const formatDateTime = (iso?: string | null): string => {
  if (!iso) return "-";
  const formatted = appFormatDateTime(iso);
  return formatted || "-";
};

export const extractApiError = (err: any, fallback = "Operation failed"): string => {
  const data = err?.response?.data;
  if (!data) return err?.message || fallback;
  if (typeof data === "string") return data;
  if (Array.isArray(data)) {
    const messages = data
      .map((item) =>
        typeof item === "string"
          ? item
          : item?.detail || item?.error || (item ? String(item) : "")
      )
      .filter(Boolean);
    return messages.length > 0 ? messages.join(", ") : fallback;
  }
  if (data.error) return String(data.error);
  if (data.detail) return String(data.detail);
  const firstKey = Object.keys(data)[0];
  if (firstKey) {
    const val = data[firstKey];
    if (Array.isArray(val)) return `${firstKey}: ${val.join(", ")}`;
    if (typeof val === "string") return `${firstKey}: ${val}`;
  }
  return fallback;
};

export const triggerBlobDownload = (blob: Blob, filename: string) => {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
};

export const RiskBadge: React.FC<{ risk: RiskLevel | string }> = ({ risk }) => {
  const styles: Record<string, string> = {
    LOW: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300",
    HIGH: "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
        styles[risk] || "bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300"
      }`}
    >
      {risk}
    </span>
  );
};

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const styles: Record<string, string> = {
    DRAFT: "bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200",
    PENDING_APPROVAL: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300",
    APPROVED: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300",
    SCHEDULED: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-300",
    ACTIVE: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300",
    APPLIED: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300",
    COMPLETED: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300",
    DRY_RUN_READY: "bg-cyan-100 text-cyan-800 dark:bg-cyan-900/30 dark:text-cyan-300",
    PARTIAL_COMPLETED: "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300",
    UPLOADED: "bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200",
    VALIDATING: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300",
    APPLYING: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-300",
    REJECTED: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300",
    FAILED: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300",
    CANCELLED: "bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-300",
    SUSPENDED: "bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-300",
    SUPERSEDED: "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300",
    EXPIRED: "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300",
    ALLOW: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300",
    DENY: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300",
    INFO: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
        styles[status] || "bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300"
      }`}
    >
      {status.replace(/_/g, " ")}
    </span>
  );
};

export const FieldDiffViewer: React.FC<{
  diff?: {
    added?: Record<string, any>;
    removed?: Record<string, any>;
    changed?: Record<string, { before: any; after: any }>;
  } | null;
}> = ({ diff }) => {
  if (!diff) {
    return (
      <p className="text-xs text-gray-500 dark:text-gray-400 italic">No diff data recorded.</p>
    );
  }
  const added = Object.entries(diff.added || {});
  const removed = Object.entries(diff.removed || {});
  const changed = Object.entries(diff.changed || {});

  if (added.length === 0 && removed.length === 0 && changed.length === 0) {
    return (
      <p className="text-xs text-gray-500 dark:text-gray-400 italic">
        No field differences detected.
      </p>
    );
  }

  return (
    <div className="space-y-2 text-xs font-mono">
      {changed.map(([field, pair]) => (
        <div
          key={`chg-${field}`}
          className="rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-900/10 p-2.5"
        >
          <div className="font-semibold text-gray-800 dark:text-gray-100 mb-1">{field}</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="bg-red-50 dark:bg-red-900/20 text-red-800 dark:text-red-300 rounded px-2 py-1 break-all">
              <span className="font-bold mr-1">-</span>
              {JSON.stringify(pair.before)}
            </div>
            <div className="bg-emerald-50 dark:bg-emerald-900/20 text-emerald-800 dark:text-emerald-300 rounded px-2 py-1 break-all">
              <span className="font-bold mr-1">+</span>
              {JSON.stringify(pair.after)}
            </div>
          </div>
        </div>
      ))}
      {added.map(([field, val]) => (
        <div
          key={`add-${field}`}
          className="rounded-lg border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/50 dark:bg-emerald-900/10 p-2 break-all text-emerald-800 dark:text-emerald-300"
        >
          <span className="font-bold mr-1">+ {field}:</span>
          {JSON.stringify(val)}
        </div>
      ))}
      {removed.map(([field, val]) => (
        <div
          key={`rem-${field}`}
          className="rounded-lg border border-red-200 dark:border-red-800/60 bg-red-50/50 dark:bg-red-900/10 p-2 break-all text-red-800 dark:text-red-300"
        >
          <span className="font-bold mr-1">- {field}:</span>
          {JSON.stringify(val)}
        </div>
      ))}
    </div>
  );
};
