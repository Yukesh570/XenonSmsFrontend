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
  value: string;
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

const formatFieldValue = (raw: string): string => {
  const val = raw.trim();
  const arrowMatch = val.match(/^.*?\s*->\s*(.+)$/);
  if (arrowMatch) return arrowMatch[1].trim();
  const setToMatch = val.match(/^set to\s+(.+)$/i);
  if (setToMatch) return setToMatch[1].trim();
  if (/^cleared\b/i.test(val)) return "-";
  return val;
};

const parseActionDetails = (
  action?: string
): { summary: string; rows: ParsedFieldRow[] } | null => {
  const text = (action || "").trim();
  const match = text.match(/^(.*?)\s*\(([^()]+)\)\.?$/);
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
      rows.push({
        field: kvMatch[1].trim(),
        label: formatFieldLabel(kvMatch[1]),
        value: formatFieldValue(kvMatch[2]),
      });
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
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <Input
                  id="user-action-summary"
                  label="Summary"
                  value={parsed.summary}
                  disabled
                />
              </div>
              {parsed.rows.map((row, idx) => (
                <Input
                  key={`${row.field}-${idx}`}
                  id={`user-action-field-${row.field}-${idx}`}
                  label={row.label}
                  value={row.value}
                  disabled
                />
              ))}
            </div>
          ) : (
            <div className="p-3.5 bg-gray-50 dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-700 text-sm text-text-secondary dark:text-gray-300 whitespace-pre-wrap break-words leading-relaxed max-h-[36vh] overflow-y-auto">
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