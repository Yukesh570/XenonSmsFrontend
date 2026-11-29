import React, { useEffect, useState } from "react";
import { Check, Play, RotateCcw, Send, X } from "lucide-react";
import { toast } from "react-toastify";
import Modal from "../../ui/Modal";
import Button from "../../ui/Button";
import Input from "../../ui/Input";
import TextArea from "../../ui/TextArea";
import LoadingSpinner from "../../ui/LoadingSpinner";
import {
  activateGovernanceChangeRequestApi,
  approveGovernanceChangeRequestApi,
  cancelGovernanceChangeRequestApi,
  getBulkImportJobDetailApi,
  rejectGovernanceChangeRequestApi,
  rollbackGovernanceChangeRequestApi,
  submitGovernanceChangeRequestApi,
  type BulkImportJobDto,
  type BulkImportRowDto,
  type GovernanceChangeRequestDto,
} from "../../../api/governanceApi/governanceApi";
import {
  FieldDiffViewer,
  StatusBadge,
  extractApiError,
  formatDateTime,
  getEntityLabel,
} from "../../../pages/Governance/governanceUiHelpers";

interface ChangeRequestDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  changeRequest: GovernanceChangeRequestDto | null;
  onUpdated: (updated: GovernanceChangeRequestDto | null) => void;
}

export const ChangeRequestDetailModal: React.FC<ChangeRequestDetailModalProps> = ({
  isOpen,
  onClose,
  changeRequest,
  onUpdated,
}) => {
  const [bulkJob, setBulkJob] = useState<BulkImportJobDto | null>(null);
  const [bulkRows, setBulkRows] = useState<BulkImportRowDto[]>([]);
  const [loadingBulkRows, setLoadingBulkRows] = useState(false);
  const [decisionReason, setDecisionReason] = useState("");
  const [actionBusy, setActionBusy] = useState(false);

  useEffect(() => {
    setDecisionReason("");
  }, [changeRequest?.id, isOpen]);

  useEffect(() => {
    if (!isOpen || !changeRequest || changeRequest.action !== "BULK_APPLY") {
      setBulkJob(null);
      setBulkRows([]);
      setLoadingBulkRows(false);
      return;
    }
    const rawId =
      changeRequest.proposedPayload?.bulkImportJobId ??
      String(changeRequest.entityId || "").replace(/^BULK:/i, "");
    const bulkId = Number(rawId);
    if (!bulkId || isNaN(bulkId)) return;

    let cancelled = false;
    setLoadingBulkRows(true);
    getBulkImportJobDetailApi(bulkId, { page_size: 100 })
      .then((detail) => {
        if (!cancelled) {
          setBulkJob(detail.job);
          setBulkRows(detail.rows?.results || []);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setBulkJob(null);
          setBulkRows([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingBulkRows(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, changeRequest?.id, changeRequest?.action]);

  if (!isOpen || !changeRequest) return null;

  const runAction = async (fn: () => Promise<any>, successMsg: string) => {
    setActionBusy(true);
    try {
      const res = await fn();
      toast.success(successMsg);
      setDecisionReason("");
      if (res && res.id) {
        onUpdated(res);
      } else if (res?.changeRequest) {
        onUpdated(res.changeRequest);
      } else {
        onUpdated(null);
      }
    } catch (err) {
      toast.error(extractApiError(err, "Action failed"));
    } finally {
      setActionBusy(false);
    }
  };

  const isActionable = [
    "DRAFT",
    "PENDING_APPROVAL",
    "APPROVED",
    "SCHEDULED",
    "ACTIVE",
  ].includes(changeRequest.status);

  const clientLabel =
    changeRequest.clientScope__name ||
    (changeRequest.clientScope ? `Client #${changeRequest.clientScope}` : "Global");

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Change Request #${changeRequest.id} — ${changeRequest.action}`}
      className="max-w-4xl"
    >
      <div className="space-y-5 max-h-[80vh] overflow-y-auto px-1">
        {/* Request Overview */}
        <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
          <legend className="text-sm font-semibold text-primary px-2">
            Request Overview
          </legend>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <Input
              label="Ticket ID"
              value={`#${changeRequest.id}`}
              disabled
              className="font-mono"
            />
            <Input
              label="Status"
              value={changeRequest.status.replace(/_/g, " ")}
              disabled
            />
            <Input label="Risk Level" value={changeRequest.riskLevel || "-"} disabled />
            <Input
              label="Approvals"
              value={`${changeRequest.approvedCount} / ${changeRequest.requiredApprovals}`}
              disabled
              className="font-mono"
            />
            <Input
              label="Rule Type"
              value={
                changeRequest.entityTypeDisplay || getEntityLabel(changeRequest.entityType)
              }
              disabled
            />
            <Input
              label="Target Rule"
              value={
                changeRequest.ruleName
                  ? `${changeRequest.ruleName} (#${changeRequest.entityId || "NEW"})`
                  : `#${changeRequest.entityId || "NEW"}`
              }
              disabled
            />
            <Input label="Client Scope" value={clientLabel} disabled />
            <Input label="Action" value={changeRequest.action || "-"} disabled />
          </div>
        </fieldset>

        {/* Requester & Metadata */}
        <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
          <legend className="text-sm font-semibold text-primary px-2">
            Requester & Version Metadata
          </legend>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <Input
              label="Requester"
              value={
                changeRequest.requester__username
                  ? `${changeRequest.requester__username}${
                      changeRequest.requester__userType
                        ? ` (${changeRequest.requester__userType})`
                        : ""
                    }`
                  : "-"
              }
              disabled
            />
            <Input
              label="Base Version"
              value={`v${changeRequest.baseVersionNo}`}
              disabled
              className="font-mono"
            />
            <Input
              label="Scheduled At"
              value={formatDateTime(changeRequest.scheduledAt)}
              disabled
            />
            <Input
              label="Content Hash"
              value={changeRequest.contentHash || "-"}
              disabled
              className="font-mono text-xs"
            />
            <Input
              label="Created At"
              value={formatDateTime(changeRequest.createdAt)}
              disabled
            />
            <Input
              label="Last Updated"
              value={formatDateTime(changeRequest.updatedAt)}
              disabled
            />
          </div>
        </fieldset>

        {/* Risk Classification Reasons / Comments / Rejection */}
        {(changeRequest.riskReasons?.length > 0 ||
          changeRequest.comments ||
          changeRequest.rejectionReason) && (
          <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4 space-y-4">
            <legend className="text-sm font-semibold text-primary px-2">
              Risk & Review Context
            </legend>
            {changeRequest.riskReasons?.length > 0 && (
              <TextArea
                label="Risk Classification Reasons"
                value={changeRequest.riskReasons.map((r) => `• ${r}`).join("\n")}
                disabled
                rows={Math.min(4, Math.max(2, changeRequest.riskReasons.length))}
              />
            )}
            {changeRequest.comments && (
              <TextArea
                label="Requester Comments"
                value={changeRequest.comments}
                disabled
                rows={2}
              />
            )}
            {changeRequest.rejectionReason && (
              <TextArea
                label="Rejection Reason"
                value={changeRequest.rejectionReason}
                disabled
                rows={2}
                className="text-red-600 dark:text-red-400"
              />
            )}
          </fieldset>
        )}

        {/* Diff or Bulk Batch Preview */}
        {changeRequest.action === "BULK_APPLY" ? (
          <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4 space-y-4">
            <legend className="text-sm font-semibold text-primary px-2">
              Bulk Batch Preview
            </legend>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              <Input
                label="File Name"
                value={bulkJob?.uploadedFileName || "-"}
                disabled
                className="font-mono text-xs"
              />
              <Input
                label="Execution Mode"
                value={bulkJob?.executionMode || "-"}
                disabled
              />
              <Input
                label="Creates"
                value={String((changeRequest.diffSummary as any)?.counts?.CREATE ?? 0)}
                disabled
                className="font-mono"
              />
              <Input
                label="Updates"
                value={String((changeRequest.diffSummary as any)?.counts?.UPDATE ?? 0)}
                disabled
                className="font-mono"
              />
              <Input
                label="Deactivates / Errors"
                value={`${(changeRequest.diffSummary as any)?.counts?.DEACTIVATE ?? 0} / ${
                  (changeRequest.diffSummary as any)?.counts?.ERROR ?? 0
                }`}
                disabled
                className="font-mono"
              />
            </div>

            {loadingBulkRows ? (
              <div className="py-6 flex justify-center">
                <LoadingSpinner size="sm" />
              </div>
            ) : bulkRows.length === 0 ? (
              <p className="text-xs text-gray-500 italic">
                No staged rows found for this batch.
              </p>
            ) : (
              <div className="max-h-64 overflow-y-auto rounded-lg border border-gray-200 dark:border-gray-700">
                <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700 text-[11px]">
                  <thead className="bg-gray-50 dark:bg-gray-900/60 sticky top-0 text-gray-600 dark:text-gray-300">
                    <tr>
                      <th className="px-2.5 py-2 text-left">Row</th>
                      <th className="px-2.5 py-2 text-left">Action</th>
                      <th className="px-2.5 py-2 text-left">Target</th>
                      <th className="px-2.5 py-2 text-left">Rule Fields</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-700/60">
                    {bulkRows.map((row) => {
                      const data =
                        row.parsedData && Object.keys(row.parsedData).length > 0
                          ? row.parsedData
                          : row.rawData || {};
                      const entries = Object.entries(data).filter(
                        ([, v]) => v !== null && v !== undefined && v !== ""
                      );
                      return (
                        <tr key={row.id} className="align-top">
                          <td className="px-2.5 py-2 font-mono text-gray-500">
                            #{row.rowNo}
                          </td>
                          <td className="px-2.5 py-2">
                            <span
                              className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                row.diffType === "CREATE"
                                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300"
                                  : row.diffType === "UPDATE"
                                    ? "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300"
                                    : row.diffType === "ERROR"
                                      ? "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300"
                                      : "bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300"
                              }`}
                            >
                              {row.diffType}
                            </span>
                          </td>
                          <td className="px-2.5 py-2 font-mono text-gray-700 dark:text-gray-300">
                            {row.targetEntityId ? `#${row.targetEntityId}` : "NEW"}
                          </td>
                          <td className="px-2.5 py-2">
                            {row.validationErrors?.length > 0 && (
                              <div className="text-red-600 dark:text-red-400 font-medium mb-1">
                                {row.validationErrors.join("; ")}
                              </div>
                            )}
                            <div className="flex flex-wrap gap-1">
                              {entries.map(([k, v]) => (
                                <span
                                  key={k}
                                  className="inline-flex items-center px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 font-mono text-[10px] text-gray-800 dark:text-gray-200"
                                >
                                  <span className="text-gray-500 mr-1">{k}:</span>
                                  <span className="font-semibold">{String(v)}</span>
                                </span>
                              ))}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </fieldset>
        ) : (
          <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
            <legend className="text-sm font-semibold text-primary px-2">
              Field-Level Diff
            </legend>
            <FieldDiffViewer diff={changeRequest.diffSummary} />
          </fieldset>
        )}

        {/* Approval Signatures */}
        {changeRequest.approvals?.length > 0 && (
          <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
            <legend className="text-sm font-semibold text-primary px-2">
              Approval Signatures
            </legend>
            <div className="space-y-2 text-xs">
              {changeRequest.approvals.map((a) => (
                <div
                  key={a.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-200 dark:border-gray-700 px-3 py-2"
                >
                  <div>
                    <span className="font-semibold text-gray-900 dark:text-white">
                      Stage {a.stageNo}: {a.approver__username || "User"} ({a.approverRole})
                    </span>
                    {a.reason && <span className="text-gray-500 ml-2">— {a.reason}</span>}
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={a.decision} />
                    <span className="text-gray-400">{formatDateTime(a.approvalTime)}</span>
                  </div>
                </div>
              ))}
            </div>
          </fieldset>
        )}

        {/* Review Decision Input */}
        {isActionable && (
          <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
            <legend className="text-sm font-semibold text-primary px-2">
              Review Decision
            </legend>
            <TextArea
              label="Reason / Comment (required when rejecting)"
              placeholder="Enter an approval note, rejection reason, or rollback comment..."
              value={decisionReason}
              onChange={(e) => setDecisionReason(e.target.value)}
              rows={2}
            />
          </fieldset>
        )}

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-gray-100 dark:border-gray-700">
          <div className="flex flex-wrap items-center gap-2">
            {changeRequest.status === "DRAFT" && (
              <Button
                type="button"
                size="sm"
                variant="primary"
                disabled={actionBusy}
                onClick={() =>
                  runAction(
                    () => submitGovernanceChangeRequestApi(changeRequest.id),
                    "Submitted for approval"
                  )
                }
              >
                <Send size={13} className="mr-1" /> Submit for Approval
              </Button>
            )}

            {changeRequest.status === "PENDING_APPROVAL" && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  disabled={actionBusy}
                  onClick={() =>
                    runAction(
                      () => approveGovernanceChangeRequestApi(changeRequest.id, decisionReason),
                      "Change approved and activated live on production"
                    )
                  }
                >
                  <Check size={13} className="mr-1" /> Approve
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="danger"
                  disabled={actionBusy}
                  onClick={() => {
                    if (!decisionReason.trim()) {
                      toast.error("Please enter a rejection reason");
                      return;
                    }
                    runAction(
                      () => rejectGovernanceChangeRequestApi(changeRequest.id, decisionReason),
                      "Change request rejected"
                    );
                  }}
                >
                  <X size={13} className="mr-1" /> Reject
                </Button>
              </>
            )}

            {["APPROVED", "SCHEDULED"].includes(changeRequest.status) && (
              <Button
                type="button"
                size="sm"
                variant="primary"
                disabled={actionBusy}
                onClick={() =>
                  runAction(
                    () => activateGovernanceChangeRequestApi(changeRequest.id),
                    "Change activated on live configuration"
                  )
                }
              >
                <Play size={13} className="mr-1" /> Activate Now
              </Button>
            )}

            {changeRequest.status === "ACTIVE" && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={actionBusy}
                onClick={() =>
                  runAction(
                    () =>
                      rollbackGovernanceChangeRequestApi(changeRequest.id, {
                        comments: decisionReason || "Initiated from Approval Queue",
                        autoSubmit: true,
                      }),
                    "Rollback request created & submitted"
                  )
                }
              >
                <RotateCcw size={13} className="mr-1" /> Create Rollback Request
              </Button>
            )}

            {["DRAFT", "PENDING_APPROVAL", "APPROVED", "SCHEDULED"].includes(
              changeRequest.status
            ) && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={actionBusy}
                onClick={() =>
                  runAction(
                    () => cancelGovernanceChangeRequestApi(changeRequest.id, decisionReason),
                    "Change request cancelled"
                  )
                }
              >
                Cancel Request
              </Button>
            )}
          </div>

          <Button type="button" variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
};

export default ChangeRequestDetailModal;
