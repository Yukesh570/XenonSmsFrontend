import React, { useEffect, useState } from "react";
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
  formatDateTime,
  getEntityLabel,
  notifyApiError,
} from "../../../pages/Governance/governanceUiHelpers";
import { usePagePermissions } from "../../../hooks/usePagePermissions";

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
  const { canCreate, canUpdate, canDelete } = usePagePermissions();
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
      notifyApiError(err, "Action failed");
    } finally {
      setActionBusy(false);
    }
  };

  const canCancelRequest = canDelete || canUpdate;
  const canCreateOrSubmit = canCreate || canUpdate;
  const canReviewRequest = canUpdate;

  const isActionable =
    (canCancelRequest || canCreateOrSubmit || canReviewRequest) &&
    [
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
                <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700 text-xs">
                  <thead className="bg-gray-50 dark:bg-gray-900/60 sticky top-0 text-text-secondary dark:text-gray-300 font-semibold">
                    <tr>
                      <th className="px-3 py-2 text-left">Row</th>
                      <th className="px-3 py-2 text-left">Action</th>
                      <th className="px-3 py-2 text-left">Target</th>
                      <th className="px-3 py-2 text-left">Rule Fields</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                    {bulkRows.map((row) => {
                      const data =
                        row.parsedData && Object.keys(row.parsedData).length > 0
                          ? row.parsedData
                          : row.rawData || {};
                      const entries = Object.entries(data).filter(
                        ([, v]) => v !== null && v !== undefined && v !== ""
                      );
                      return (
                        <tr key={row.id} className="align-top hover:bg-gray-50 dark:hover:bg-gray-800/50">
                          <td className="px-3 py-2 font-mono text-text-secondary">
                            #{row.rowNo}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            <StatusBadge status={row.diffType} />
                          </td>
                          <td className="px-3 py-2 font-mono text-text-primary dark:text-gray-300 whitespace-nowrap">
                            {row.targetEntityId ? `#${row.targetEntityId}` : "NEW"}
                          </td>
                          <td className="px-3 py-2">
                            {row.validationErrors?.length > 0 && (
                              <div className="text-red-600 dark:text-red-400 font-medium mb-1">
                                {row.validationErrors.join("; ")}
                              </div>
                            )}
                            <div className="flex flex-wrap gap-1.5">
                              {entries.map(([k, v]) => (
                                <span
                                  key={k}
                                  className="inline-flex items-center px-2 py-0.5 rounded bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 font-mono text-xs text-text-primary dark:text-gray-200"
                                >
                                  <span className="text-text-secondary dark:text-gray-400 mr-1">{k}:</span>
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
            <div className="space-y-2 text-sm">
              {changeRequest.approvals.map((a) => (
                <div
                  key={a.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50 px-3 py-2"
                >
                  <div>
                    <span className="font-semibold text-text-primary dark:text-white">
                      Stage {a.stageNo}: {a.approver__username || "User"} ({a.approverRole})
                    </span>
                    {a.reason && <span className="text-text-secondary dark:text-gray-400 ml-2">— {a.reason}</span>}
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={a.decision} />
                    <span className="text-xs text-text-secondary dark:text-gray-400">{formatDateTime(a.approvalTime)}</span>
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
        <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-gray-100 dark:border-gray-700">
          <Button type="button" variant="secondary" onClick={onClose}>
            Close
          </Button>

          {canCancelRequest &&
            ["DRAFT", "PENDING_APPROVAL", "APPROVED", "SCHEDULED"].includes(
              changeRequest.status
            ) && (
              <Button
                type="button"
                variant="secondary"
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

          {canCreateOrSubmit && changeRequest.status === "ACTIVE" && (
            <Button
              type="button"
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
              Create Rollback Request
            </Button>
          )}

          {canReviewRequest && changeRequest.status === "PENDING_APPROVAL" && (
            <>
              <Button
                type="button"
                variant="secondary"
                className="text-red-600 border-red-200 hover:bg-red-50 dark:text-red-400 dark:border-red-800/60 dark:hover:bg-red-900/20"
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
                Reject
              </Button>
              <Button
                type="button"
                variant="primary"
                disabled={actionBusy}
                onClick={() =>
                  runAction(
                    () => approveGovernanceChangeRequestApi(changeRequest.id, decisionReason),
                    "Change approved and activated live on production"
                  )
                }
              >
                Approve
              </Button>
            </>
          )}

          {canCreateOrSubmit && changeRequest.status === "DRAFT" && (
            <Button
              type="button"
              variant="primary"
              disabled={actionBusy}
              onClick={() =>
                runAction(
                  () => submitGovernanceChangeRequestApi(changeRequest.id),
                  "Submitted for approval"
                )
              }
            >
              Submit for Approval
            </Button>
          )}

          {canReviewRequest && ["APPROVED", "SCHEDULED"].includes(changeRequest.status) && (
            <Button
              type="button"
              variant="primary"
              disabled={actionBusy}
              onClick={() =>
                runAction(
                  () => activateGovernanceChangeRequestApi(changeRequest.id),
                  "Change activated on live configuration"
                )
              }
            >
              Activate Now
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
};

export default ChangeRequestDetailModal;
