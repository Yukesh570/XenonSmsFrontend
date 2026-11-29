import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Play,
  RefreshCw,
  Send,
  Upload,
} from "lucide-react";
import { toast } from "react-toastify";
import Button from "../../ui/Button";
import Input from "../../ui/Input";
import Select from "../../ui/Select";
import Modal from "../../ui/Modal";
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
  RiskBadge,
  StatusBadge,
  extractApiError,
  formatDateTime,
  getEntityLabel,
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
  const [isOpen, setIsOpen] = useState(false);
  const [executionMode, setExecutionMode] = useState<"ALL_OR_NOTHING" | "PARTIAL">(
    "ALL_OR_NOTHING"
  );
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  // Recent jobs scoped to this entityType (and client if selected)
  const [jobs, setJobs] = useState<BulkImportJobDto[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(false);

  // Active dry-run preview job + rows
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
      toast.error(extractApiError(err, "Failed to load bulk CSV history"));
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
      toast.error(extractApiError(err, "Failed to load dry-run preview"));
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
      toast.error(extractApiError(err, "Failed to download CSV template"));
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
      toast.error(extractApiError(err, "Failed to export live CSV"));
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
      setActiveJob(job);
      setActiveRows([]);
      loadJobs();
    } catch (err) {
      toast.error(extractApiError(err, "Bulk upload failed"));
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
      toast.error(extractApiError(err, "Failed to submit batch"));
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
      toast.error(extractApiError(err, "Failed to apply batch"));
    } finally {
      setActionBusy(false);
    }
  };

  const handleDownloadErrors = async (jobId: number) => {
    try {
      const blob = await downloadBulkErrorsCsvApi(jobId);
      triggerBlobDownload(blob, `bulk_import_${jobId}_errors.csv`);
    } catch (err) {
      toast.error(extractApiError(err, "Failed to download error CSV"));
    }
  };

  const handleCloseModal = () => {
    setIsOpen(false);
    setActiveJob(null);
    setActiveRows([]);
    setSelectedFile(null);
  };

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

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5 text-xs">
                <div className="font-semibold text-gray-900 dark:text-white">
                  {entityLabel}
                  {clientScopeId ? (
                    <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-medium bg-primary/10 text-primary">
                      Client #{clientScopeId}
                    </span>
                  ) : (
                    <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300">
                      Global / All Clients
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-gray-500 dark:text-gray-400">
                  Download a template or export current live rules, edit in Excel/CSV, then upload for dry-run validation.
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" size="xs" variant="secondary" onClick={handleDownloadTemplate}>
                  <Download size={13} className="mr-1" /> Template CSV
                </Button>
                <Button type="button" size="xs" variant="secondary" onClick={handleExportLive}>
                  <Download size={13} className="mr-1" /> Export Live CSV
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
              <Select
                label="Execution Mode"
                value={executionMode}
                onChange={(val) => setExecutionMode(val as "ALL_OR_NOTHING" | "PARTIAL")}
                options={[
                  { value: "ALL_OR_NOTHING", label: "All-or-Nothing (Strict Atomic)" },
                  { value: "PARTIAL", label: "Partial (Apply Valid Rows, Export Errors)" },
                ]}
              />

              <div className="flex items-center gap-2">
                <label className="flex-1 cursor-pointer rounded-lg border border-dashed border-gray-300 dark:border-gray-600 px-3 py-2 text-xs text-gray-700 dark:text-gray-200 hover:border-primary truncate">
                  <input
                    type="file"
                    accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    className="hidden"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  />
                  {selectedFile ? selectedFile.name : "Choose .csv or .xlsx file..."}
                </label>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  disabled={!selectedFile || uploading}
                  onClick={handleUploadDryRun}
                >
                  <Upload size={14} className="mr-1" />
                  {uploading ? "Uploading..." : "Upload & Submit"}
                </Button>
              </div>
            </div>
          </fieldset>

          {/* Recent Imports */}
          <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4 space-y-3">
            <legend className="text-sm font-semibold text-primary px-2">
              Recent {entityLabel} Imports
            </legend>

            <div className="flex justify-end">
              <Button type="button" size="xs" variant="secondary" onClick={loadJobs}>
                <RefreshCw size={12} className="mr-1" /> Refresh
              </Button>
            </div>

            {loadingJobs ? (
              <div className="py-6 flex justify-center">
                <LoadingSpinner />
              </div>
            ) : jobs.length === 0 ? (
              <div className="py-6 text-center text-xs text-gray-500">
                No recent bulk CSV imports for {entityLabel}.
              </div>
            ) : (
              <div className="max-h-48 overflow-y-auto rounded-lg border border-gray-200 dark:border-gray-700">
                <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700 text-[11px]">
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-700/60">
                    {jobs.map((job) => {
                      const isViewing = activeJob?.id === job.id;
                      return (
                        <tr
                          key={job.id}
                          className={
                            isViewing
                              ? "bg-primary/5 dark:bg-primary/10"
                              : "hover:bg-gray-50 dark:hover:bg-gray-700/30"
                          }
                        >
                          <td className="px-3 py-2 font-mono font-semibold">#{job.id}</td>
                          <td className="px-3 py-2 truncate max-w-[180px]">
                            {job.uploadedFileName}
                          </td>
                          <td className="px-3 py-2 font-mono">
                            {job.validRowCount}/{job.rowCount} ok
                          </td>
                          <td className="px-3 py-2">
                            <StatusBadge status={job.status} />
                          </td>
                          <td className="px-3 py-2 text-gray-500">
                            {formatDateTime(job.createdAt)}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <Button
                              type="button"
                              size="xs"
                              variant={isViewing ? "primary" : "secondary"}
                              onClick={() => {
                                if (isViewing) {
                                  setActiveJob(null);
                                  setActiveRows([]);
                                } else {
                                  loadJobDetail(job.id);
                                }
                              }}
                            >
                              {isViewing ? (
                                <>
                                  <EyeOff size={12} className="mr-1" /> Close
                                </>
                              ) : (
                                <>
                                  <Eye size={12} className="mr-1" /> Open
                                </>
                              )}
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </fieldset>

          {/* Active Job Detail / Preview (below Recent Imports) */}
          {activeJob && (
            <fieldset className="border border-primary/40 rounded-lg p-4 space-y-4">
              <legend className="text-sm font-semibold text-primary px-2">
                Preview: Job #{activeJob.id} ({activeJob.uploadedFileName})
              </legend>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <StatusBadge status={activeJob.status} />
                  <RiskBadge risk={activeJob.riskLevel} />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveJob(null);
                    setActiveRows([]);
                  }}
                  className="text-xs text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
                >
                  Close Preview
                </button>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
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
                <Input
                  label="Errors"
                  value={String(activeJob.errorRowCount)}
                  disabled
                  className={
                    activeJob.errorRowCount > 0 ? "font-mono text-red-600 font-semibold" : "font-mono"
                  }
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
              </div>

              {(activeJob.status === "DRY_RUN_READY" ||
                activeJob.changeRequestStatus === "APPROVED" ||
                activeJob.status === "APPROVED" ||
                activeJob.errorRowCount > 0) && (
                <div className="flex flex-wrap items-center gap-2">
                  {activeJob.status === "DRY_RUN_READY" && (
                    <Button
                      type="button"
                      size="xs"
                      variant="primary"
                      disabled={
                        actionBusy ||
                        (activeJob.executionMode === "ALL_OR_NOTHING" &&
                          activeJob.errorRowCount > 0)
                      }
                      onClick={() => handleSubmitJob(activeJob.id)}
                    >
                      <Send size={12} className="mr-1" /> Submit for Approval
                    </Button>
                  )}

                  {(activeJob.changeRequestStatus === "APPROVED" ||
                    activeJob.status === "APPROVED") && (
                    <Button
                      type="button"
                      size="xs"
                      variant="primary"
                      disabled={actionBusy}
                      onClick={() => handleApplyJob(activeJob.id)}
                    >
                      <Play size={12} className="mr-1" /> Apply Approved Batch
                    </Button>
                  )}

                  {activeJob.errorRowCount > 0 && (
                    <Button
                      type="button"
                      size="xs"
                      variant="secondary"
                      onClick={() => handleDownloadErrors(activeJob.id)}
                    >
                      <Download size={12} className="mr-1" /> Download Error CSV
                    </Button>
                  )}
                </div>
              )}

              {["UPLOADED", "VALIDATING", "APPLYING"].includes(activeJob.status) && (
                <div className="flex items-center gap-2 rounded-lg bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 px-3 py-2 text-xs text-blue-800 dark:text-blue-200">
                  <LoadingSpinner size="sm" />
                  <span>
                    {activeJob.status === "APPLYING"
                      ? "Applying approved batch in background worker... this view updates automatically."
                      : "Validating rows & building diff preview in background worker..."}
                  </span>
                </div>
              )}

              {activeJob.status === "FAILED" &&
                (activeJob.dryRunSummary?.applyError || activeJob.dryRunSummary?.taskError) && (
                  <div className="rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                    {activeJob.dryRunSummary?.applyError || activeJob.dryRunSummary?.taskError}
                  </div>
                )}

              {loadingRows ? (
                <div className="py-6 flex justify-center">
                  <LoadingSpinner />
                </div>
              ) : (
                <div className="max-h-56 overflow-y-auto border border-gray-200 dark:border-gray-700 rounded-lg">
                  <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700 text-[11px]">
                    <thead className="bg-gray-50 dark:bg-gray-900/60 sticky top-0 text-gray-600 dark:text-gray-300">
                      <tr>
                        <th className="px-2.5 py-1.5 text-left">Row</th>
                        <th className="px-2.5 py-1.5 text-left">Action</th>
                        <th className="px-2.5 py-1.5 text-left">Target ID</th>
                        <th className="px-2.5 py-1.5 text-left">Validation / Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-700/60">
                      {activeRows.map((row) => (
                        <tr key={row.id}>
                          <td className="px-2.5 py-1.5 font-mono">#{row.rowNo}</td>
                          <td className="px-2.5 py-1.5 font-semibold">{row.diffType}</td>
                          <td className="px-2.5 py-1.5 font-mono">
                            {row.targetEntityId || "NEW"}
                          </td>
                          <td className="px-2.5 py-1.5">
                            {row.validationErrors?.length > 0 ? (
                              <span className="text-red-600 dark:text-red-400">
                                {row.validationErrors.join("; ")}
                              </span>
                            ) : row.applyError ? (
                              <span className="text-red-600 dark:text-red-400">
                                {row.applyError}
                              </span>
                            ) : (
                              <span className="inline-flex items-center text-emerald-600">
                                <CheckCircle2 size={12} className="mr-1" />{" "}
                                {row.applyStatus || "Valid"}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </fieldset>
          )}

          {/* Footer Actions */}
          <div className="flex justify-end pt-4 border-t border-gray-100 dark:border-gray-700">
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
