import React from "react";
import Modal from "../ui/Modal";
import Button from "../ui/Button";
import Input from "../ui/Input";
import { type UserActionData } from "../../api/userActionApi/LogApi";
import { formatDateTime } from "../../helper/dateFormatter";

interface UserActionModalProps {
  isOpen: boolean;
  onClose: () => void;
  viewLog: UserActionData | null;
}

interface ParsedFieldRow {
  field: string;
  label: string;
  before?: string;
  after?: string;
  value?: string;
  isDiff: boolean;
}

const UPPERCASE_TOKENS = new Set([
  "id",
  "ip",
  "tps",
  "url",
  "utc",
  "iso2",
  "iso3",
  "mcc",
  "mnc",
  "sms",
  "smpp",
  "smtp",
  "imap",
  "ssl",
  "tls",
  "vat",
  "dlr",
  "ton",
  "npi",
]);

const formatFieldLabel = (raw: string): string => {
  const spaced = raw
    .trim()
    .replace(/_/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ");
  return spaced
    .split(" ")
    .map((word) =>
      UPPERCASE_TOKENS.has(word.toLowerCase())
        ? word.toUpperCase()
        : word.charAt(0).toUpperCase() + word.slice(1)
    )
    .join(" ");
};

const parseFieldDiff = (field: string, raw: string): ParsedFieldRow => {
  const val = raw.trim();
  const label = formatFieldLabel(field);

  const arrowMatch = val.match(/^(.*?)\s*->\s*(.+)$/);
  if (arrowMatch) {
    return {
      field: field.trim(),
      label,
      before: arrowMatch[1].trim(),
      after: arrowMatch[2].trim(),
      isDiff: true,
    };
  }

  const setToMatch = val.match(/^set to\s+(.+)$/i);
  if (setToMatch) {
    return {
      field: field.trim(),
      label,
      before: "empty",
      after: setToMatch[1].trim(),
      isDiff: true,
    };
  }

  const clearedMatch = val.match(/^cleared\s*\(was\s+(.+)\)$/i);
  if (clearedMatch) {
    return {
      field: field.trim(),
      label,
      before: clearedMatch[1].trim(),
      after: "empty",
      isDiff: true,
    };
  }

  if (/^cleared\b/i.test(val)) {
    return {
      field: field.trim(),
      label,
      before: "-",
      after: "empty",
      isDiff: true,
    };
  }

  return {
    field: field.trim(),
    label,
    value: val,
    isDiff: false,
  };
};

const parseActionDetails = (
  action?: string
): { summary: string; rows: ParsedFieldRow[] } | null => {
  const text = (action || "").trim();
  const match = text.match(/^(.*?)\s*\((.+)\)\.?$/);
  if (!match) return null;

  const summary = match[1].trim();
  const inner = match[2].trim();
  // Split only before a new "fieldName: " entry so commas inside values (e.g. addresses like "chobhar,kathamandu") stay intact
  const parts = inner.split(/,\s*(?=[^,:()]+:\s)/).filter(Boolean);
  if (parts.length === 0) return null;

  const rows: ParsedFieldRow[] = [];

  for (const part of parts) {
    const kvMatch = part.match(/^([^:]+):\s*(.*)$/);
    if (kvMatch) {
      rows.push(parseFieldDiff(kvMatch[1], kvMatch[2]));
      continue;
    }

    // If any segment doesn't look like a field entry, fall back to raw text
    return null;
  }

  return rows.length > 0 ? { summary, rows } : null;
};

export const UserActionModal: React.FC<UserActionModalProps> = ({
  isOpen,
  onClose,
  viewLog,
}) => {
  if (!isOpen || !viewLog) return null;

  const parsed = parseActionDetails(viewLog.action);
  const diffRows = parsed ? parsed.rows.filter((r) => r.isDiff) : [];
  const plainRows = parsed ? parsed.rows.filter((r) => !r.isDiff) : [];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Log Details"
      className="max-w-2xl"
    >
      <div className="space-y-5">
        <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
          <legend className="text-sm font-semibold text-primary px-2">
            Log Information
          </legend>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              id="user-action-username"
              label="Username"
              value={viewLog.username || "-"}
              disabled
            />
            <Input
              id="user-action-module"
              label="Module"
              value={viewLog.title || "-"}
              disabled
            />
            <div className="md:col-span-2">
              <Input
                id="user-action-time"
                label="Time"
                value={formatDateTime(viewLog.createdAt)}
                disabled
              />
            </div>
          </div>
        </fieldset>

        <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
          <legend className="text-sm font-semibold text-primary px-2">
            Action Details
          </legend>

          {parsed ? (
            <div className="space-y-4">
              <Input
                id="user-action-summary"
                label="Summary"
                value={parsed.summary}
                disabled
              />

              {diffRows.length > 0 && (
                <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/70 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                        <th className="px-3.5 py-2.5">Field</th>
                        <th className="px-3.5 py-2.5">Before</th>
                        <th className="w-8 px-1 py-2.5 text-center"></th>
                        <th className="px-3.5 py-2.5">After</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200 dark:divide-gray-700/70 text-sm">
                      {diffRows.map((row, idx) => (
                        <tr
                          key={`${row.field}-${idx}`}
                          className="bg-white dark:bg-gray-900/40"
                        >
                          <td className="px-3.5 py-2.5 font-medium text-gray-800 dark:text-gray-200 whitespace-nowrap">
                            {row.label}
                          </td>
                          <td className="px-3.5 py-2.5">
                            <span className="inline-block rounded bg-red-500/15 px-2 py-0.5 font-mono text-xs text-red-700 dark:text-red-300 break-all">
                              {row.before ?? "empty"}
                            </span>
                          </td>
                          <td className="px-1 py-2.5 text-center text-gray-400 dark:text-gray-500">
                            →
                          </td>
                          <td className="px-3.5 py-2.5">
                            <span className="inline-block rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-xs text-emerald-700 dark:text-emerald-300 break-all">
                              {row.after ?? "empty"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {plainRows.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {plainRows.map((row, idx) => (
                    <Input
                      key={`${row.field}-${idx}`}
                      id={`user-action-field-${row.field}-${idx}`}
                      label={row.label}
                      value={row.value ?? "-"}
                      disabled
                    />
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="p-3.5 bg-gray-100 dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 text-sm text-gray-500 dark:text-gray-500 cursor-not-allowed whitespace-pre-wrap break-words leading-relaxed max-h-[36vh] overflow-y-auto">
              {viewLog.action}
            </div>
          )}
        </fieldset>

        <div className="flex justify-end pt-4 border-t border-gray-200 dark:border-gray-700">
          <Button type="button" variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
};