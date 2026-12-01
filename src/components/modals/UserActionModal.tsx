import React from "react";
import { ArrowRight, History } from "lucide-react";
import Modal from "../ui/Modal";
import Button from "../ui/Button";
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

const parseActionDetails = (
  action?: string
): { summary: string; rows: ParsedFieldRow[]; hasDiff: boolean } | null => {
  const text = (action || "").trim();
  const match = text.match(/^(.*?)\s*\(([^()]+)\)\.?$/);
  if (!match) return null;

  const summary = match[1].trim();
  const inner = match[2].trim();
  // Split only before a new "fieldName: " entry so commas inside values (e.g. addresses like "chobhar,kathamandu") stay intact
  const parts = inner.split(/,\s*(?=[^,:()]+:\s)/).filter(Boolean);
  if (parts.length === 0) return null;

  const rows: ParsedFieldRow[] = [];
  let hasDiff = false;

  for (const part of parts) {
    const diffMatch = part.match(/^([^:]+):\s*(.*?)\s*->\s*(.*)$/);
    if (diffMatch) {
      hasDiff = true;
      rows.push({
        field: diffMatch[1].trim(),
        label: formatFieldLabel(diffMatch[1]),
        before: diffMatch[2].trim(),
        after: diffMatch[3].trim(),
        isDiff: true,
      });
      continue;
    }

    const kvMatch = part.match(/^([^:]+):\s*(.*)$/);
    if (kvMatch) {
      rows.push({
        field: kvMatch[1].trim(),
        label: formatFieldLabel(kvMatch[1]),
        value: kvMatch[2].trim(),
        isDiff: false,
      });
      continue;
    }

    // If any segment doesn't look like a field entry, fall back to raw text
    return null;
  }

  return rows.length > 0 ? { summary, rows, hasDiff } : null;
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
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Username
            </label>
            <div className="mt-1 text-sm text-text-primary dark:text-white font-mono">
              {viewLog.username}
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Module
            </label>
            <div className="mt-1 text-sm text-text-primary dark:text-white">
              {viewLog.title}
            </div>
          </div>
          <div className="col-span-2">
            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Time
            </label>
            <div className="mt-1 flex items-center gap-1.5 text-sm text-text-primary dark:text-white">
              <History size={14} className="text-orange-400" />
              {formatDateTime(viewLog.createdAt)}
            </div>
          </div>
        </div>

        <div className="pt-2">
          <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
            Action Details
          </label>

          {parsed ? (
            <div className="mt-2 space-y-3">
              <div className="px-3.5 py-2.5 bg-gray-50 dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-700 text-sm font-medium text-text-primary dark:text-white">
                {parsed.summary}
              </div>

              <div className="rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden max-h-[40vh] overflow-y-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead className="bg-gray-50 dark:bg-gray-800/80 border-b border-gray-200 dark:border-gray-700 sticky top-0">
                    {parsed.hasDiff ? (
                      <tr>
                        <th className="px-3.5 py-2 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                          Field
                        </th>
                        <th className="px-3.5 py-2 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                          Before
                        </th>
                        <th className="px-2 py-2 w-6" />
                        <th className="px-3.5 py-2 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                          After
                        </th>
                      </tr>
                    ) : (
                      <tr>
                        <th className="px-3.5 py-2 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                          Field
                        </th>
                        <th className="px-3.5 py-2 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                          Value
                        </th>
                      </tr>
                    )}
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-800 bg-white dark:bg-gray-900/50">
                    {parsed.rows.map((row, idx) =>
                      parsed.hasDiff ? (
                        <tr key={`${row.field}-${idx}`}>
                          <td className="px-3.5 py-2.5 font-medium text-text-primary dark:text-gray-200 whitespace-nowrap align-top">
                            {row.label}
                          </td>
                          {row.isDiff ? (
                            <>
                              <td className="px-3.5 py-2.5 align-top break-words">
                                <span className="inline-block px-2 py-0.5 rounded bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300 font-mono text-xs">
                                  {row.before || "empty"}
                                </span>
                              </td>
                              <td className="px-1 py-2.5 align-top text-gray-400">
                                <ArrowRight size={14} className="mt-0.5" />
                              </td>
                              <td className="px-3.5 py-2.5 align-top break-words">
                                <span className="inline-block px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 font-mono text-xs">
                                  {row.after || "empty"}
                                </span>
                              </td>
                            </>
                          ) : (
                            <td colSpan={3} className="px-3.5 py-2.5 align-top break-words">
                              <span className="inline-block px-2 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 font-mono text-xs">
                                {row.value}
                              </span>
                            </td>
                          )}
                        </tr>
                      ) : (
                        <tr key={`${row.field}-${idx}`}>
                          <td className="px-3.5 py-2.5 font-medium text-text-primary dark:text-gray-200 whitespace-nowrap align-top">
                            {row.label}
                          </td>
                          <td className="px-3.5 py-2.5 text-text-secondary dark:text-gray-300 break-words align-top font-mono text-xs">
                            {row.value}
                          </td>
                        </tr>
                      )
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="mt-2 p-4 bg-gray-50 dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-700 text-sm text-text-secondary dark:text-gray-300 whitespace-pre-wrap break-words leading-relaxed max-h-[40vh] overflow-y-auto shadow-inner">
              {viewLog.action}
            </div>
          )}
        </div>

        <div className="mt-6 flex justify-end">
          <Button type="button" variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
};