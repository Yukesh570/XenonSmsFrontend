import React from "react";
import { toast } from "react-toastify";
import {
  GOVERNED_ENTITY_OPTIONS,
  type RiskLevel,
} from "../../api/governanceApi/governanceApi";
import { formatDateTime as appFormatDateTime } from "../../helper/dateFormatter";
import { StatusBadge as AppStatusBadge } from "../../components/ui/StatusBadge";
import TextArea from "../../components/ui/TextArea";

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

export const notifyApiError = (err: any, fallback = "Operation failed") => {
  if (err?.__permissionToastShown) return;
  toast.error(extractApiError(err, fallback));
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

export const RiskBadge: React.FC<{ risk: RiskLevel | string }> = ({ risk }) => (
  <AppStatusBadge status={risk} />
);

export { AppStatusBadge as StatusBadge };

export const FieldDiffViewer: React.FC<{
  diff?: {
    added?: Record<string, any>;
    removed?: Record<string, any>;
    changed?: Record<string, { before: any; after: any }>;
  } | null;
}> = ({ diff }) => {
  if (!diff) {
    return (
      <p className="text-sm text-text-secondary dark:text-gray-400">
        No diff data recorded.
      </p>
    );
  }

  const payload: Record<string, any> = {};
  if (diff.changed && Object.keys(diff.changed).length > 0) {
    payload.changed = diff.changed;
  }
  if (diff.added && Object.keys(diff.added).length > 0) {
    payload.added = diff.added;
  }
  if (diff.removed && Object.keys(diff.removed).length > 0) {
    payload.removed = diff.removed;
  }

  if (Object.keys(payload).length === 0) {
    return (
      <p className="text-sm text-text-secondary dark:text-gray-400">
        No field differences detected.
      </p>
    );
  }

  const jsonStr = JSON.stringify(payload, null, 2);
  const rows = Math.min(18, Math.max(6, jsonStr.split("\n").length));

  return (
    <TextArea
      label=""
      value={jsonStr}
      disabled
      rows={rows}
      className="font-mono text-xs"
    />
  );
};
