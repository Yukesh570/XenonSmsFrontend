import React, { useEffect, useState } from "react";
import Modal from "../../ui/Modal";
import Button from "../../ui/Button";
import Input from "../../ui/Input";
import TextArea from "../../ui/TextArea";
import {
  getHttpDlrLogsApi,
  type HttpDlrLogData,
} from "../../../api/clientApi/clientApi";
import { formatDateTime } from "../../../helper/dateFormatter";

export interface HttpMessageMeta {
  dlr_webhook_url?: string | null;
  client_reference_id?: string | null;
  http_api_key_id?: number | null;
  http_api_key_name?: string | null;
  clientDlrPushed?: boolean | null;
}

interface HttpDlrLogsModalProps {
  isOpen: boolean;
  onClose: () => void;
  messageId: string | null;
  messageMeta?: HttpMessageMeta | null;
}

export const HttpDlrLogsModal: React.FC<HttpDlrLogsModalProps> = ({
  isOpen,
  onClose,
  messageId,
  messageMeta,
}) => {
  const [logs, setLogs] = useState<HttpDlrLogData[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !messageId) {
      setLogs([]);
      setError(null);
      return;
    }

    let isCancelled = false;
    const fetchLogs = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const res = await getHttpDlrLogsApi({ message_id: messageId });
        if (isCancelled) return;
        const items = Array.isArray(res) ? res : res?.results || [];
        setLogs(items);
      } catch (err: any) {
        if (isCancelled) return;
        setError(
          err?.response?.data?.detail ||
            err?.message ||
            "Failed to fetch HTTP DLR logs."
        );
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    };

    fetchLogs();

    return () => {
      isCancelled = true;
    };
  }, [isOpen, messageId]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`View HTTP DLR Logs${messageId ? ` — ${messageId}` : ""}`}
      className="max-w-3xl"
    >
      <div className="space-y-4">
        {messageMeta && (
          <div className="rounded-xl border border-gray-200 dark:border-gray-700 p-4 space-y-3 bg-gray-50/50 dark:bg-gray-800/30">
            <div className="text-xs font-semibold text-primary dark:text-green-400">
              HTTP Submission Details
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Input
                label="HTTP API Key"
                value={
                  messageMeta.http_api_key_name
                    ? `${messageMeta.http_api_key_name}${messageMeta.http_api_key_id ? ` (#${messageMeta.http_api_key_id})` : ""}`
                    : messageMeta.http_api_key_id
                      ? `#${messageMeta.http_api_key_id}`
                      : "-"
                }
                disabled
              />
              <Input
                label="Client Reference ID"
                value={messageMeta.client_reference_id || "-"}
                disabled
              />
              <Input
                label="DLR Webhook URL"
                value={messageMeta.dlr_webhook_url || "Not configured"}
                disabled
              />
              <Input
                label="DLR Pushed"
                value={messageMeta.clientDlrPushed ? "Yes" : "No"}
                disabled
              />
            </div>
          </div>
        )}

        {isLoading ? (
          <div className="py-8 text-center text-sm text-text-secondary dark:text-gray-400">
            Loading HTTP DLR logs...
          </div>
        ) : error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
            {error}
          </div>
        ) : logs.length === 0 ? (
          <div className="py-6 text-center text-sm text-text-secondary dark:text-gray-400">
            {messageMeta && !messageMeta.dlr_webhook_url
              ? "No webhook DLR was dispatched because no DLR Webhook URL was configured for this message."
              : "No HTTP DLR logs found for this message."}
          </div>
        ) : (
          <div className="space-y-4">
            {logs.map((log) => (
              <div
                key={log.id}
                className="rounded-xl border border-gray-200 dark:border-gray-700 p-4 space-y-4"
              >
                <div className="text-xs font-semibold text-primary dark:text-green-400">
                  Attempt #{log.attempt_number}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Input
                    label="Status"
                    value={log.success ? "Success" : "Failed"}
                    disabled
                  />
                  <Input
                    label="HTTP Status Code"
                    value={
                      log.response_status_code != null
                        ? String(log.response_status_code)
                        : "-"
                    }
                    disabled
                  />
                  <Input
                    label="Latency (ms)"
                    value={log.latency_ms != null ? `${log.latency_ms} ms` : "-"}
                    disabled
                  />
                  <Input
                    label="Created At"
                    value={log.created_at ? formatDateTime(log.created_at) : "-"}
                    disabled
                  />
                </div>

                {(!messageMeta?.dlr_webhook_url ||
                  log.webhook_url !== messageMeta.dlr_webhook_url) && (
                  <Input
                    label="Webhook URL"
                    value={log.webhook_url || "-"}
                    disabled
                  />
                )}

                {log.error_message && (
                  <Input
                    label="Error Message"
                    value={log.error_message}
                    disabled
                  />
                )}

                {log.request_payload &&
                  Object.keys(log.request_payload).length > 0 && (
                    <div className="space-y-3 pt-2 border-t border-gray-200 dark:border-gray-700">
                      <div className="text-xs font-semibold text-primary dark:text-green-400">
                        Request Payload
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {Object.entries(log.request_payload).map(([key, val]) => {
                          const label = key
                            .replace(/_/g, " ")
                            .replace(/\b\w/g, (c) => c.toUpperCase());
                          const displayValue =
                            val === null || val === undefined || val === ""
                              ? "-"
                              : typeof val === "object"
                                ? JSON.stringify(val)
                                : String(val);
                          return (
                            <Input
                              key={key}
                              label={label}
                              value={displayValue}
                              disabled
                            />
                          );
                        })}
                      </div>
                    </div>
                  )}

                {log.response_body_preview && (
                  <TextArea
                    label="Response Body"
                    value={log.response_body_preview}
                    rows={5}
                    disabled
                  />
                )}
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-end pt-3 border-t border-border-light dark:border-gray-700">
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
};

export default HttpDlrLogsModal;
