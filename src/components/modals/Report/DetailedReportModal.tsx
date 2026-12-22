import React, { useEffect, useState } from "react";
import { FileText, Webhook } from "lucide-react";
import Modal from "../../ui/Modal";
import Button from "../../ui/Button";
import Input from "../../ui/Input";
import TextArea from "../../ui/TextArea";
import RuleBadge from "../../ui/RuleBadge";
import { type DetailedReportData } from "../../../api/reportApi/detailedReportApi";
import {
  getHttpDlrLogsApi,
  type HttpDlrLogData,
} from "../../../api/clientApi/clientApi";
import { formatDateTime } from "../../../helper/dateFormatter";

interface DetailedReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  viewLog: DetailedReportData | null;
}

export const DetailedReportModal: React.FC<DetailedReportModalProps> = ({
  isOpen,
  onClose,
  viewLog,
}) => {
  const [activeTab, setActiveTab] = useState<"details" | "webhook">("details");
  const [dlrLogs, setDlrLogs] = useState<HttpDlrLogData[]>([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState(false);
  const [logsError, setLogsError] = useState<string | null>(null);
  const [loadedForMsgId, setLoadedForMsgId] = useState<string | null>(null);

  const isHttpMessage = viewLog?.submission_channel === "HTTP";
  const messageId = viewLog?.text_message_id || null;

  useEffect(() => {
    setActiveTab("details");
    setDlrLogs([]);
    setLogsError(null);
    setLoadedForMsgId(null);
  }, [isOpen, messageId]);

  useEffect(() => {
    if (
      !isOpen ||
      !isHttpMessage ||
      activeTab !== "webhook" ||
      !messageId ||
      loadedForMsgId === messageId
    ) {
      return;
    }

    let cancelled = false;
    const fetchLogs = async () => {
      setIsLoadingLogs(true);
      setLogsError(null);
      try {
        const res = await getHttpDlrLogsApi({ message_id: messageId });
        if (cancelled) return;
        const items = Array.isArray(res) ? res : res?.results || [];
        setDlrLogs(items);
        setLoadedForMsgId(messageId);
      } catch (err: any) {
        if (cancelled) return;
        setLogsError(
          err?.response?.data?.detail ||
            err?.message ||
            "Failed to fetch HTTP DLR logs."
        );
      } finally {
        if (!cancelled) {
          setIsLoadingLogs(false);
        }
      }
    };

    fetchLogs();
    return () => {
      cancelled = true;
    };
  }, [isOpen, isHttpMessage, activeTab, messageId, loadedForMsgId]);

  if (!isOpen || !viewLog) return null;

  // Helper to extract rule ID strings from array, number, or string (filtering out empty arrays/values)
  const formatRuleList = (raw: any): string[] => {
    if (!raw) return [];
    if (Array.isArray(raw)) {
      return raw.filter((id) => id != null && String(id).trim() !== "").map((id) => `#${id}`);
    }
    const str = String(raw).trim();
    if (!str || str.toLowerCase() === "none") return [];
    return [str.startsWith("#") ? str : `#${str}`];
  };

  const senderRules = viewLog.senderTranslationRuleId
    ? [`#${viewLog.senderTranslationRuleId}`]
    : [];
  const destRules = formatRuleList(viewLog.destinationTranslationRuleIds ?? (viewLog as any).destination_translation_rule_ids);
  const textRules = formatRuleList(viewLog.textTranslationRuleIds ?? (viewLog as any).text_translation_rule_ids);
  const vendorRules = formatRuleList(viewLog.vendorTransformRuleIds ?? (viewLog as any).vendor_transform_rule_ids);

  const hasEffectiveRules = senderRules.length > 0 || destRules.length > 0 || textRules.length > 0;
  const hasVendorRules = vendorRules.length > 0;

  // Normalized values across Ingress, Effective, and Egress (Vendor)
  const rawSender = viewLog.source_addr || viewLog.senderId || "-";
  const effectiveSender = viewLog.effectiveSenderId || rawSender;
  const vendorSender = viewLog.finalVendorSenderId || (viewLog as any).final_vendor_sender_id || effectiveSender;

  const rawDestination = viewLog.originalDestination || (viewLog as any).original_destination || viewLog.destination || "-";
  const effectiveDestination = viewLog.effectiveDestination || (viewLog as any).effective_destination || viewLog.destination || "-";
  const vendorDestination = viewLog.finalVendorDestination || (viewLog as any).final_vendor_destination || effectiveDestination;

  const rawSegments = viewLog.originalSegmentCount ?? (viewLog as any).original_segment_count ?? viewLog.part_total ?? "-";
  const effectiveSegments = viewLog.effectiveSegmentCount ?? (viewLog as any).effective_segment_count ?? viewLog.part_total ?? "-";
  const vendorSegments = viewLog.finalVendorSegmentCount ?? (viewLog as any).final_vendor_segment_count ?? effectiveSegments;

  const rawText = viewLog.originalMessageText || (viewLog as any).original_text || viewLog.content || "";
  const effectiveText = viewLog.effectiveMessageText || (viewLog as any).effective_text || (viewLog as any).effectiveText || viewLog.content || "";
  const vendorText = viewLog.finalVendorMessageText || (viewLog as any).final_vendor_text || effectiveText;

  const hasTextTransform =
    (rawText && effectiveText && rawText !== effectiveText) ||
    (effectiveText && vendorText && effectiveText !== vendorText) ||
    (vendorText && vendorText !== viewLog.content);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Detailed Report Information"
      className="max-w-4xl"
    >
      <div className="space-y-5 px-1">
        {isHttpMessage && (
          <div className="flex border-b border-gray-200 dark:border-gray-700 space-x-6">
            <button
              type="button"
              onClick={() => setActiveTab("details")}
              className={`flex items-center gap-2 pb-2.5 text-sm font-medium border-b-2 transition-colors ${
                activeTab === "details"
                  ? "border-primary text-primary"
                  : "border-transparent text-text-secondary hover:text-text-primary"
              }`}
            >
              <FileText size={15} />
              Message Details
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("webhook")}
              className={`flex items-center gap-2 pb-2.5 text-sm font-medium border-b-2 transition-colors ${
                activeTab === "webhook"
                  ? "border-primary text-primary"
                  : "border-transparent text-text-secondary hover:text-text-primary"
              }`}
            >
              <Webhook size={15} />
              HTTP Webhook DLRs
            </button>
          </div>
        )}

        {activeTab === "details" && (
          <>
        {/* Message Identity & Status */}
        <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
          <legend className="text-sm font-semibold text-primary px-2">
            Message Identity & Status
          </legend>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <Input label="Text Message ID" value={viewLog.text_message_id || "-"} disabled />
            <Input label="Destination" value={rawDestination} disabled />
            <Input label="Status" value={viewLog.submitStatus || "-"} disabled className="capitalize" />
            <Input label="Sender ID" value={viewLog.senderId || "-"} disabled />
          </div>
        </fieldset>

        {/* Client & Billing */}
        <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
          <legend className="text-sm font-semibold text-primary px-2">
            Client & Billing
          </legend>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Input label="Client" value={viewLog.client || "-"} disabled />
            <Input label="Company" value={viewLog.company || "-"} disabled />
            <Input label="Base Client Charge" value={String(viewLog.base_client_charge ?? viewLog.client_charge ?? "0")} disabled />
          </div>
        </fieldset>

        {/* HTTP API & DLR */}
        <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
          <legend className="text-sm font-semibold text-primary px-2">
            HTTP API & DLR
          </legend>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <Input label="Submission Channel" value={viewLog.submission_channel || "-"} disabled />
            <Input label="Client Reference ID" value={viewLog.client_reference_id || "-"} disabled />
            <Input label="Client DLR Pushed" value={viewLog.clientDlrPushed ? "Yes" : "No"} disabled />
            <Input label="HTTP API Key ID" value={viewLog.http_api_key_id !== null && viewLog.http_api_key_id !== undefined ? String(viewLog.http_api_key_id) : "-"} disabled />
            <Input label="HTTP API Key Name" value={viewLog.http_api_key_name || "-"} disabled />
            <div className="md:col-span-2 lg:col-span-3">
              <Input label="DLR Webhook URL" value={viewLog.dlr_webhook_url || "-"} disabled />
            </div>
          </div>
        </fieldset>

        {/* Vendor & Routing */}
        <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
          <legend className="text-sm font-semibold text-primary px-2">
            Vendor & Routing
          </legend>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <Input label="Vendor" value={viewLog.vendor || "-"} disabled />
            <Input label="Vendor Msg ID" value={viewLog.vendor_msg_id || "-"} disabled />
            <Input label="Base Vendor Charge" value={String(viewLog.base_vendor_charge ?? viewLog.vendor_charge ?? "0")} disabled />
            <Input label="Country" value={viewLog.countryName || (viewLog as any).country || "-"} disabled />
            <Input label="Country MCC" value={viewLog.countryMCC || "-"} disabled />
            <Input label="Operator MNC" value={viewLog.operatorMNC || "-"} disabled />
          </div>
        </fieldset>

        {/* Transmission & Timestamps */}
        <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
          <legend className="text-sm font-semibold text-primary px-2">
            Transmission & Timestamps
          </legend>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <Input label="Encoding" value={viewLog.encoding || "-"} disabled />
            <Input label="Character Count" value={String(viewLog.characterCount ?? (viewLog as any).character_count ?? "-")} disabled />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
            <Input label="Request Time" value={formatDateTime(viewLog.request_time)} disabled />
            <Input label="Queued At" value={formatDateTime(viewLog.message_queued_at)} disabled />
            <Input label="Delivered At" value={formatDateTime(viewLog.message_delivered_at)} disabled />
            <Input label="Failed At" value={formatDateTime(viewLog.message_failed_at)} disabled />
          </div>
          <TextArea
            label="Failure Reason"
            value={viewLog.failure_reason || "-"}
            disabled
            rows={3}
          />
        </fieldset>

        {/* Transformation Lifecycle */}
        <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
          <legend className="text-sm font-semibold text-primary px-2">
            Transformation Lifecycle
          </legend>

          <div className="rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 dark:bg-gray-800/60 border-b border-gray-200 dark:border-gray-700">
                <tr className="text-xs font-semibold text-text-secondary dark:text-gray-400">
                  <th className="px-4 py-2.5 w-32">Entity</th>
                  <th className="px-4 py-2.5">Ingress (Client)</th>
                  <th className="px-4 py-2.5">Effective</th>
                  <th className="px-4 py-2.5">Egress (Vendor)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800 bg-white dark:bg-gray-900/40 text-text-primary dark:text-gray-200">
                {/* SENDER ID */}
                <tr>
                  <td className="px-4 py-2.5 font-medium text-text-secondary dark:text-gray-400">
                    Sender ID
                  </td>
                  <td className="px-4 py-2.5">
                    {rawSender}
                  </td>
                  <td className="px-4 py-2.5 font-medium">
                    {effectiveSender}
                    {viewLog.senderTranslationRuleId ? (
                      <span className="ml-2 inline-flex items-center">
                        <RuleBadge id={viewLog.senderTranslationRuleId} type="sender" labelPrefix="Rule" />
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-2.5">
                    {vendorSender}
                  </td>
                </tr>

                {/* DESTINATION */}
                <tr>
                  <td className="px-4 py-2.5 font-medium text-text-secondary dark:text-gray-400">
                    Destination
                  </td>
                  <td className="px-4 py-2.5">
                    {rawDestination}
                  </td>
                  <td className="px-4 py-2.5 font-medium">
                    {effectiveDestination}
                    {destRules.length > 0 && (
                      <span className="ml-2 inline-flex items-center gap-1">
                        {destRules.map((rid) => (
                          <RuleBadge key={rid} id={rid} type="destination" labelPrefix="Rule" />
                        ))}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2.5">
                    {vendorDestination}
                  </td>
                </tr>

                {/* SEGMENTS */}
                <tr>
                  <td className="px-4 py-2.5 font-medium text-text-secondary dark:text-gray-400">
                    Segments
                  </td>
                  <td className="px-4 py-2.5">
                    {rawSegments}
                  </td>
                  <td className="px-4 py-2.5 font-medium">
                    {effectiveSegments}
                  </td>
                  <td className="px-4 py-2.5">
                    {vendorSegments}
                  </td>
                </tr>

                {/* APPLIED RULES */}
                <tr>
                  <td className="px-4 py-2.5 font-medium text-text-secondary dark:text-gray-400">
                    Applied Rules
                  </td>
                  <td className="px-4 py-2.5 text-text-secondary dark:text-gray-400">
                    —
                  </td>
                  <td className="px-4 py-2.5">
                    {hasEffectiveRules ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {destRules.map((rid) => (
                          <RuleBadge key={rid} id={rid} type="destination" />
                        ))}
                        {senderRules.map((rid) => (
                          <RuleBadge key={rid} id={rid} type="sender" />
                        ))}
                        {textRules.map((rid) => (
                          <RuleBadge key={rid} id={rid} type="text" />
                        ))}
                      </div>
                    ) : (
                      <span className="text-gray-400 dark:text-gray-500">
                        None
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2.5">
                    {hasVendorRules ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {vendorRules.map((rid) => (
                          <RuleBadge key={rid} id={rid} type="vendor" />
                        ))}
                      </div>
                    ) : (
                      <span className="text-gray-400 dark:text-gray-500">
                        None
                      </span>
                    )}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </fieldset>

        {/* Message Content */}
        <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
          <legend className="text-sm font-semibold text-primary px-2">
            Message Content
          </legend>
          {hasTextTransform ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <TextArea
                label="Ingress Text (Client)"
                value={rawText}
                disabled
                rows={4}
              />
              <TextArea
                label="Effective Text"
                value={effectiveText || viewLog.content || ""}
                disabled
                rows={4}
              />
              <TextArea
                label="Egress Text (Vendor)"
                value={vendorText || effectiveText || viewLog.content || ""}
                disabled
                rows={4}
              />
            </div>
          ) : (
            <TextArea
              label="Message Text"
              value={viewLog.content || "No message content available."}
              disabled
              rows={4}
            />
          )}
        </fieldset>
          </>
        )}

        {isHttpMessage && activeTab === "webhook" && (
          <div className="space-y-4">
            <div className="rounded-xl border border-gray-200 dark:border-gray-700 p-4 space-y-3 bg-gray-50/50 dark:bg-gray-800/30">
              <div className="text-xs font-semibold text-primary dark:text-green-400">
                HTTP Submission Details
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <Input
                  label="HTTP API Key"
                  value={
                    viewLog.http_api_key_name
                      ? `${viewLog.http_api_key_name}${viewLog.http_api_key_id ? ` (#${viewLog.http_api_key_id})` : ""}`
                      : viewLog.http_api_key_id
                        ? `#${viewLog.http_api_key_id}`
                        : "-"
                  }
                  disabled
                />
                <Input
                  label="Client Reference ID"
                  value={viewLog.client_reference_id || "-"}
                  disabled
                />
                <Input
                  label="DLR Webhook URL"
                  value={viewLog.dlr_webhook_url || "Not configured"}
                  disabled
                />
                <Input
                  label="DLR Pushed"
                  value={viewLog.clientDlrPushed ? "Yes" : "No"}
                  disabled
                />
              </div>
            </div>

            {isLoadingLogs ? (
              <div className="py-8 text-center text-sm text-text-secondary dark:text-gray-400">
                Loading HTTP DLR logs...
              </div>
            ) : logsError ? (
              <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                {logsError}
              </div>
            ) : dlrLogs.length === 0 ? (
              <div className="py-6 text-center text-sm text-text-secondary dark:text-gray-400">
                {!viewLog.dlr_webhook_url
                  ? "No webhook DLR was dispatched because no DLR Webhook URL was configured for this message."
                  : "No HTTP DLR logs found for this message."}
              </div>
            ) : (
              <div className="space-y-4">
                {dlrLogs.map((log) => (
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

                    {(!viewLog.dlr_webhook_url ||
                      log.webhook_url !== viewLog.dlr_webhook_url) && (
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
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex justify-end pt-4 border-t border-gray-100 dark:border-gray-700">
          <Button type="button" variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
};

export default DetailedReportModal;
