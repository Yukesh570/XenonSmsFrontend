import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Download,
  FileSpreadsheet,
  Play,
  Send,
  Upload,
} from "lucide-react";
import { toast } from "react-toastify";
import { usePagePermissions } from "../../../hooks/usePagePermissions";
import Button from "../../ui/Button";
import Input from "../../ui/Input";
import Select from "../../ui/Select";
import Modal from "../../ui/Modal";
import ModalDataTable from "../../ui/ModalDataTable";
import LoadingSpinner from "../../ui/LoadingSpinner";
import {
  applyBulkImportJobApi,
  downloadBulkCsvTemplateApi,
  downloadBulkErrorsCsvApi,
  exportBulkCanonicalCsvApi,
  getBulkImportJobDetailApi,
  getBulkImportJobsApi,
  submitBulkImportJobApi,
  uploadBulkImportCsvApi,
  type BulkImportJobDto,
  type BulkImportRowDto,
  type GovernedEntityType,
} from "../../../api/governanceApi/governanceApi";
import {
  StatusBadge,
  formatDateTime,
  getEntityLabel,
  notifyApiError,
  triggerBlobDownload,
} from "../../../pages/Governance/governanceUiHelpers";

interface BulkCsvModalButtonProps {
  entityType: GovernedEntityType;
  targetEntity?: "DESTINATION" | "MESSAGE_TEXT";
  titleLabel?: string;
  clientScopeId?: number | null;
  buttonLabel?: string;
  size?: "sm" | "default";
  onApplied?: () => void;
}

export const BulkCsvModalButton: React.FC<BulkCsvModalButtonProps> = ({
  entityType,
  targetEntity,
  titleLabel,
  clientScopeId = null,
  buttonLabel = "Bulk CSV",
  size = "default",
  onApplied,
}) => {
  const { canCreate, canUpdate } = usePagePermissions();
  const canModify = canCreate || canUpdate;
  const [isOpen, setIsOpen] = useState(false);
  const [executionMode, setExecutionMode] = useState<"ALL_OR_NOTHING" | "PARTIAL">(
    "ALL_OR_NOTHING"
  );
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [jobs, setJobs] = useState<BulkImportJobDto[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(false);

  const [activeJob, setActiveJob] = useState<BulkImportJobDto | null>(null);
  const [activeRows, setActiveRows] = useState<BulkImportRowDto[]>([]);
  const [loadingRows, setLoadingRows] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  const entityLabel = titleLabel || getEntityLabel(entityType);

  const loadJobs = useCallback(async () => {
    setLoadingJobs(true);
    try {
      const params: Record<string, any> = { entityType, page_size: 10 };
      if (clientScopeId) params.client = clientScopeId;
      const res = await getBulkImportJobsApi(params);
      setJobs(res.results || []);
    } catch (err) {
      notifyApiError(err, "Failed to load bulk CSV history");
    } finally {
      setLoadingJobs(false);
    }
  }, [entityType, clientScopeId]);

  useEffect(() => {
    if (isOpen) {
      loadJobs();
    }
  }, [isOpen, loadJobs]);

  // Auto-poll background Celery job while VALIDATING / APPLYING / UPLOADED
  useEffect(() => {
    if (!isOpen || !activeJob) return;
    if (!["UPLOADED", "VALIDATING", "APPLYING"].includes(activeJob.status)) return;

    const prevStatus = activeJob.status;
    const jobId = activeJob.id;
    const timer = window.setInterval(async () => {
      try {
        const detail = await getBulkImportJobDetailApi(jobId, { page_size: 100 });
        setActiveJob(detail.job);
        setActiveRows(detail.rows?.results || []);
        if (
          detail.job.status !== prevStatus &&
          !["UPLOADED", "VALIDATING", "APPLYING"].includes(detail.job.status)
        ) {
          loadJobs();
          if (detail.job.status === "PENDING_APPROVAL") {
            toast.success(
              `Validated & submitted to Approval Queue${
                detail.job.changeRequest ? ` (#${detail.job.changeRequest})` : ""
              }`
            );
          } else if (detail.job.status === "DRY_RUN_READY") {
            if (detail.job.errorRowCount > 0) {
              toast.warning(
                `Dry-run found ${detail.job.errorRowCount} error row(s) — fix errors before submitting`
              );
            } else {
              toast.success(`Dry-run ready for ${detail.job.uploadedFileName}`);
            }
          } else if (["COMPLETED", "PARTIAL_COMPLETED"].includes(detail.job.status)) {
            toast.success(`Bulk batch applied (${detail.job.status.replace(/_/g, " ")})`);
            onApplied?.();
          } else if (detail.job.status === "FAILED") {
            const errMsg =
              detail.job.dryRunSummary?.applyError ||
              detail.job.dryRunSummary?.taskError ||
              "Background bulk job failed";
            toast.error(errMsg);
          }
        }
      } catch {
        // Ignore transient poll hiccup; next tick will retry
      }
    }, 1500);

    return () => window.clearInterval(timer);
  }, [isOpen, activeJob?.id, activeJob?.status, loadJobs, onApplied]);

  const loadJobDetail = async (jobId: number) => {
    setLoadingRows(true);
    try {
      const detail = await getBulkImportJobDetailApi(jobId, { page_size: 100 });
      setActiveJob(detail.job);
      setActiveRows(detail.rows?.results || []);
    } catch (err) {
      notifyApiError(err, "Failed to load dry-run preview");
    } finally {
      setLoadingRows(false);
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      const blob = await downloadBulkCsvTemplateApi(entityType, {
        targetEntity,
        client: clientScopeId || undefined,
      });
      const suffix = targetEntity ? `_${targetEntity.toLowerCase()}` : "";
      triggerBlobDownload(blob, `${entityType.toLowerCase()}${suffix}_template.csv`);
    } catch (err) {
      notifyApiError(err, "Failed to download CSV template");
    }
  };

  const handleExportLive = async () => {
    try {
      const blob = await exportBulkCanonicalCsvApi(
        entityType,
        clientScopeId || undefined,
        targetEntity
      );
      const suffix = targetEntity ? `_${targetEntity.toLowerCase()}` : "";
      triggerBlobDownload(blob, `${entityType.toLowerCase()}${suffix}_export.csv`);
    } catch (err) {
      notifyApiError(err, "Failed to export live CSV");
    }
  };

  const handleUploadDryRun = async () => {
    if (!selectedFile) {
      toast.error("Please choose a .csv or .xlsx file first");
      return;
    }
    const fd = new FormData();
    fd.append("file", selectedFile);
    fd.append("entityType", entityType);
    fd.append("executionMode", executionMode);
    if (clientScopeId) {
      fd.append("clientScope", String(clientScopeId));
    }

    setUploading(true);
    try {
      const job = await uploadBulkImportCsvApi(fd);
      toast.info(`Uploaded ${job.uploadedFileName} — validating rows in background...`);
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setActiveJob(job);
      setActiveRows([]);
      loadJobs();
    } catch (err) {
      notifyApiError(err, "Bulk upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmitJob = async (jobId: number) => {
    setActionBusy(true);
    try {
      const updated = await submitBulkImportJobApi(jobId);
      setActiveJob(updated);
      toast.success("Bulk batch submitted for governance approval");
      loadJobs();
    } catch (err) {
      notifyApiError(err, "Failed to submit batch");
    } finally {
      setActionBusy(false);
    }
  };

  const handleApplyJob = async (jobId: number) => {
    setActionBusy(true);
    try {
      const updated = await applyBulkImportJobApi(jobId);
      setActiveJob(updated);
      toast.info("Batch queued for background apply...");
      loadJobs();
    } catch (err) {
      notifyApiError(err, "Failed to apply batch");
    } finally {
      setActionBusy(false);
    }
  };

  const handleDownloadErrors = async (jobId: number) => {
    try {
      const blob = await downloadBulkErrorsCsvApi(jobId);
      triggerBlobDownload(blob, `bulk_import_${jobId}_errors.csv`);
    } catch (err) {
      notifyApiError(err, "Failed to download error CSV");
    }
  };

  const handleCloseModal = () => {
    setIsOpen(false);
    setActiveJob(null);
    setActiveRows([]);
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const toggleJobPreview = (job: BulkImportJobDto) => {
    if (activeJob?.id === job.id) {
      setActiveJob(null);
      setActiveRows([]);
    } else {
      loadJobDetail(job.id);
    }
  };

  if (!canModify) {
    return null;
  }

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size={size}
        onClick={() => setIsOpen(true)}
        leftIcon={<FileSpreadsheet size={size === "sm" ? 14 : 15} />}
      >
        {buttonLabel}
      </Button>

      <Modal
        isOpen={isOpen}
        onClose={handleCloseModal}
        title={`Bulk CSV — ${entityLabel}`}
        className="max-w-4xl"
      >
        <div className="space-y-5 max-h-[80vh] overflow-y-auto px-1">
          {/* Template & Upload */}
          <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4 space-y-4">
            <legend className="text-sm font-semibold text-primary px-2">
              Template & Upload
            </legend>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5 text-sm">
                <div className="font-semibold text-text-primary dark:text-white flex items-center gap-2">
                  <span>{entityLabel}</span>
                  <span className="px-2 py-0.5 rounded text-xs font-medium bg-gray-100 dark:bg-gray-700 text-text-secondary dark:text-gray-300 border border-gray-200 dark:border-gray-600">
                    {clientScopeId ? `Client #${clientScopeId}` : "Global"}
                  </span>
                </div>
                <div className="text-xs text-text-secondary dark:text-gray-400">
                  Download template, export rules, or upload a file for validation.
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={handleDownloadTemplate}
                  leftIcon={<Download size={14} />}
                >
                  Template CSV
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={handleExportLive}
                  leftIcon={<Download size={14} />}
                >
                  Export Live CSV
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
              <div>
                <Select
                  label="Execution Mode"
                  value={executionMode}
                  onChange={(val) => setExecutionMode(val as "ALL_OR_NOTHING" | "PARTIAL")}
                  options={[
                    { value: "ALL_OR_NOTHING", label: "All-or-Nothing (Strict Atomic)" },
                    { value: "PARTIAL", label: "Partial (Apply Valid Rows)" },
                  ]}
                  clearable={false}
                />
              </div>

              <div className="md:col-span-2 flex flex-col">
                <label className="mb-1.5 block text-xs font-medium text-text-secondary dark:text-gray-400 truncate">
                  CSV / XLSX File
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    className="flex-1 h-[34px] flex items-center gap-2 px-3 rounded-lg border border-dashed border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-800/50 hover:border-primary text-xs sm:text-sm text-text-secondary dark:text-gray-300 transition-colors truncate text-left disabled:opacity-50"
                  >
                    <Upload size={14} className="shrink-0 text-gray-400" />
                    <span className="truncate">
                      {selectedFile ? (
                        <span className="font-medium text-text-primary dark:text-white">
                          {selectedFile.name}
                        </span>
                      ) : (
                        "Choose .csv or .xlsx file..."
                      )}
                    </span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    className="hidden"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    disabled={!selectedFile || uploading}
                    onClick={handleUploadDryRun}
                    leftIcon={<Upload size={14} />}
                  >
                    {uploading ? "Uploading..." : "Upload & Submit"}
                  </Button>
                </div>
              </div>
            </div>
          </fieldset>

          {/* Recent Imports */}
          <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4 space-y-3">
            <legend className="text-sm font-semibold text-primary px-2">
              Recent {entityLabel} Imports
            </legend>

            <ModalDataTable
              data={jobs}
              headers={["S.N.", "Job ID", "File Name", "Valid Rows", "Status", "Created At"]}
              isLoading={loadingJobs}
              hideTopBar={true}
              density="compact"
              tableMaxHeight="210px"
              emptyMessage={`No recent bulk imports for ${entityLabel}.`}
              renderRow={(job, index) => {
                const isViewing = activeJob?.id === job.id;
                return (
                  <tr
                    key={job.id}
                    onDoubleClick={() => toggleJobPreview(job)}
                    className={`border-b border-gray-200 dark:border-gray-700 transition-colors cursor-pointer ${
                      isViewing
                        ? "bg-primary/5 dark:bg-primary/10"
                        : "hover:bg-gray-50 dark:hover:bg-gray-700/40"
                    }`}
                  >
                    <td className="px-4 py-2.5 text-sm text-text-primary dark:text-white whitespace-nowrap">
                      {index + 1}
                    </td>
                    <td
                      className="px-4 py-2.5 text-sm font-mono font-semibold text-primary hover:underline whitespace-nowrap"
                      onClick={() => toggleJobPreview(job)}
                    >
                      #{job.id}
                    </td>
                    <td
                      className="px-4 py-2.5 text-sm font-medium text-primary hover:underline whitespace-nowrap truncate max-w-[220px]"
                      onClick={() => toggleJobPreview(job)}
                      title={job.uploadedFileName}
                    >
                      {job.uploadedFileName}
                    </td>
                    <td className="px-4 py-2.5 text-sm font-mono text-text-secondary dark:text-gray-300 whitespace-nowrap">
                      {job.validRowCount}/{job.rowCount}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <StatusBadge status={job.status} />
                    </td>
                    <td className="px-4 py-2.5 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap">
                      {formatDateTime(job.createdAt)}
                    </td>
                  </tr>
                );
              }}
            />
          </fieldset>

          {/* Active Job Detail / Preview */}
          {activeJob && (
            <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4 space-y-4">
              <legend className="text-sm font-semibold text-primary px-2">
                Preview: Job #{activeJob.id} ({activeJob.uploadedFileName})
              </legend>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <Input
                  label="Status"
                  value={activeJob.status.replace(/_/g, " ")}
                  disabled
                />
                <Input
                  label="Risk Level"
                  value={activeJob.riskLevel || "-"}
                  disabled
                />
                <Input
                  label="Approval Ticket"
                  value={
                    activeJob.changeRequest
                      ? `#${activeJob.changeRequest} (${activeJob.changeRequestStatus || ""})`
                      : "Not submitted"
                  }
                  disabled
                  className="font-mono"
                />
                <Input
                  label="Errors"
                  value={String(activeJob.errorRowCount)}
                  disabled
                  className="font-mono"
                />
                <Input
                  label="Creates"
                  value={String(activeJob.dryRunSummary?.counts?.CREATE ?? 0)}
                  disabled
                  className="font-mono"
                />
                <Input
                  label="Updates"
                  value={String(activeJob.dryRunSummary?.counts?.UPDATE ?? 0)}
                  disabled
                  className="font-mono"
                />
                <Input
                  label="Deactivates"
                  value={String(activeJob.dryRunSummary?.counts?.DEACTIVATE ?? 0)}
                  disabled
                  className="font-mono"
                />
              </div>

              {(activeJob.status === "DRY_RUN_READY" ||
                activeJob.changeRequestStatus === "APPROVED" ||
                activeJob.status === "APPROVED" ||
                activeJob.errorRowCount > 0) && (
                <div className="flex flex-wrap items-center gap-2">
                  {activeJob.status === "DRY_RUN_READY" && (
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      disabled={
                        actionBusy ||
                        (activeJob.executionMode === "ALL_OR_NOTHING" &&
                          activeJob.errorRowCount > 0)
                      }
                      leftIcon={<Send size={13} />}
                      onClick={() => handleSubmitJob(activeJob.id)}
                    >
                      Submit for Approval
                    </Button>
                  )}

                  {(activeJob.changeRequestStatus === "APPROVED" ||
                    activeJob.status === "APPROVED") && (
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      disabled={actionBusy}
                      leftIcon={<Play size={13} />}
                      onClick={() => handleApplyJob(activeJob.id)}
                    >
                      Apply Approved Batch
                    </Button>
                  )}

                  {activeJob.errorRowCount > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      leftIcon={<Download size={13} />}
                      onClick={() => handleDownloadErrors(activeJob.id)}
                    >
                      Download Error CSV
                    </Button>
                  )}
                </div>
              )}

              {["UPLOADED", "VALIDATING", "APPLYING"].includes(activeJob.status) && (
                <div className="flex items-center gap-2 rounded-lg bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 px-3 py-2 text-xs text-text-secondary dark:text-gray-300">
                  <LoadingSpinner size="sm" />
                  <span>
                    {activeJob.status === "APPLYING"
                      ? "Applying approved batch in background worker..."
                      : "Validating rows & building diff preview..."}
                  </span>
                </div>
              )}

              {activeJob.status === "FAILED" &&
                (activeJob.dryRunSummary?.applyError || activeJob.dryRunSummary?.taskError) && (
                  <div className="rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                    {activeJob.dryRunSummary?.applyError || activeJob.dryRunSummary?.taskError}
                  </div>
                )}

              <ModalDataTable
                data={activeRows}
                headers={["S.N.", "Row", "Action", "Target ID", "Validation / Status"]}
                isLoading={loadingRows}
                hideTopBar={true}
                density="compact"
                tableMaxHeight="220px"
                emptyMessage="No staged rows found for this job."
                renderRow={(row, index) => (
                  <tr
                    key={row.id}
                    className="border-b border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/40 transition-colors"
                  >
                    <td className="px-4 py-2.5 text-sm text-text-primary dark:text-white whitespace-nowrap">
                      {index + 1}
                    </td>
                    <td className="px-4 py-2.5 text-sm font-mono text-text-secondary whitespace-nowrap">
                      #{row.rowNo}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <StatusBadge status={row.diffType} />
                    </td>
                    <td className="px-4 py-2.5 text-sm font-mono text-text-secondary whitespace-nowrap">
                      {row.targetEntityId ? `#${row.targetEntityId}` : "NEW"}
                    </td>
                    <td className="px-4 py-2.5 text-sm whitespace-nowrap">
                      {row.validationErrors?.length > 0 ? (
                        <span className="text-red-600 dark:text-red-400">
                          {row.validationErrors.join("; ")}
                        </span>
                      ) : row.applyError ? (
                        <span className="text-red-600 dark:text-red-400">
                          {row.applyError}
                        </span>
                      ) : (
                        <StatusBadge status={row.applyStatus || "VALID"} customText={row.applyStatus || "Valid"} />
                      )}
                    </td>
                  </tr>
                )}
              />

              <div className="flex justify-end">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setActiveJob(null);
                    setActiveRows([]);
                  }}
                >
                  Close Preview
                </Button>
              </div>
            </fieldset>
          )}

          {/* Footer Actions */}
          <div className="flex justify-end gap-3 pt-4 border-t border-gray-100 dark:border-gray-700">
            <Button type="button" variant="secondary" onClick={handleCloseModal}>
              Close
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
};

export default BulkCsvModalButton;
