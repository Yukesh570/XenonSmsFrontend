import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Code,
  Eye,
  GitCompare,
  History,
  RefreshCw,
  RotateCcw,
  Search,
} from "lucide-react";
import { toast } from "react-toastify";
import Button from "../../../components/ui/Button";
import Input from "../../../components/ui/Input";
import Select from "../../../components/ui/Select";
import TextArea from "../../../components/ui/TextArea";
import LoadingSpinner from "../../../components/ui/LoadingSpinner";
import {
  GOVERNED_ENTITY_OPTIONS,
  createGovernanceChangeRequestApi,
  getGovernanceChangeRequestsApi,
  getGovernanceRuleHistoryApi,
  getGovernanceRuleVersionsListApi,
  rollbackGovernanceChangeRequestApi,
  type GovernanceRuleHistoryResponse,
  type GovernedEntityType,
  type GovernedRuleVersionDto,
  type GovernedRuleVersionListDto,
} from "../../../api/governanceApi/governanceApi";
import {
  FieldDiffViewer,
  StatusBadge,
  extractApiError,
  formatDateTime,
  getEntityLabel,
} from "../governanceUiHelpers";

interface RuleHistoryTabProps {
  selectedClientId?: number | null;
}

// Helper to compute inline field differences between two snapshots
function getSnapshotDiff(
  current: Record<string, any>,
  previous?: Record<string, any>
): { field: string; before: any; after: any }[] {
  if (!previous) return [];
  const diffs: { field: string; before: any; after: any }[] = [];
  const allKeys = new Set([...Object.keys(current), ...Object.keys(previous)]);
  for (const key of allKeys) {
    if (key.startsWith("_") || key === "compiledPatternHash") continue;
    const vBefore = previous[key];
    const vAfter = current[key];
    if (JSON.stringify(vBefore) !== JSON.stringify(vAfter)) {
      diffs.push({ field: key, before: vBefore, after: vAfter });
    }
  }
  return diffs;
}

// Human-friendly label mapping for common rule fields
const FIELD_LABELS: Record<string, string> = {
  name: "Rule Name",
  action: "Action",
  targetEntity: "Target",
  replacement: "Replacement",
  prefixValue: "Prefix Match",
  destinationPattern: "Destination Pattern",
  destinationMatchType: "Destination Match Type",
  senderPattern: "Sender Pattern",
  senderMatchType: "Sender Match Type",
  textPattern: "Text Pattern",
  textMatchType: "Text Match Type",
  priority: "Priority",
  status: "Status",
  isActive: "Is Active",
  country: "Country ID",
  stopProcessing: "Stop Processing",
  description: "Description",
  allowMacros: "Allow Macros",
  client: "Client ID",
};

// Formatted, human-readable snapshot card using disabled Inputs
const CleanSnapshotCard: React.FC<{
  snapshot: Record<string, any>;
  diffs: { field: string; before: any; after: any }[];
  isInitialVersion?: boolean;
}> = ({ snapshot, diffs, isInitialVersion }) => {
  const [showRawJson, setShowRawJson] = useState(false);

  const keyEntries = Object.entries(snapshot).filter(([key, val]) => {
    if (key.startsWith("_") || key === "compiledPatternHash") return false;
    return val !== null && val !== undefined && val !== "";
  });

  return (
    <div className="space-y-4">
      {/* Visual Diff Highlight (What changed in this revision) */}
      {diffs.length > 0 && (
        <div className="rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-900/10 p-3 space-y-2">
          <div className="text-[11px] font-semibold text-amber-900 dark:text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
            <GitCompare size={13} /> Field Changes in this Version
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
            {diffs.map(({ field, before, after }) => (
              <div
                key={field}
                className="bg-white dark:bg-gray-800 rounded-md border border-gray-200 dark:border-gray-700 p-2 space-y-1"
              >
                <span className="font-semibold text-gray-700 dark:text-gray-300">
                  {FIELD_LABELS[field] || field}:
                </span>
                <div className="flex items-center gap-2 font-mono text-[11px]">
                  <span className="line-through text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 px-1.5 py-0.5 rounded">
                    {before === null ? "null" : String(before)}
                  </span>
                  <span className="text-gray-400">→</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/20 px-1.5 py-0.5 rounded">
                    {after === null ? "null" : String(after)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {isInitialVersion && (
        <div className="text-[11px] font-medium text-gray-500 italic">
          Initial baseline snapshot recorded when governance tracking was enabled.
        </div>
      )}

      {/* Snapshot Fields Grid using disabled Input components */}
      <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
        <legend className="text-xs font-semibold text-primary px-2">
          Snapshot Fields
        </legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
          {keyEntries.map(([k, val]) => (
            <Input
              key={k}
              label={FIELD_LABELS[k] || k}
              value={
                typeof val === "boolean"
                  ? val
                    ? "Yes"
                    : "No"
                  : typeof val === "object"
                    ? JSON.stringify(val)
                    : String(val)
              }
              disabled
            />
          ))}
        </div>
      </fieldset>

      {/* Optional Raw JSON Toggle */}
      <div>
        <button
          type="button"
          onClick={() => setShowRawJson(!showRawJson)}
          className="text-[11px] text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 flex items-center gap-1 transition-colors"
        >
          <Code size={12} /> {showRawJson ? "Hide Raw JSON" : "View Raw JSON Payload"}
        </button>
        {showRawJson && (
          <div className="mt-2">
            <TextArea
              label=""
              value={JSON.stringify(snapshot, null, 2)}
              disabled
              rows={8}
              className="font-mono text-xs"
            />
          </div>
        )}
      </div>
    </div>
  );
};

export const RuleHistoryTab: React.FC<RuleHistoryTabProps> = ({ selectedClientId }) => {
  const [versionsList, setVersionsList] = useState<GovernedRuleVersionListDto[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [listLoading, setListLoading] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 25;
  const [search, setSearch] = useState("");
  const [entityFilter, setEntityFilter] = useState("");

  // Direct / Selected Rule Inspect State
  const [inspectTarget, setInspectTarget] = useState<{
    entityType: GovernedEntityType;
    entityId: string;
  } | null>(null);
  const [entityIdInput, setEntityIdInput] = useState("");
  const [history, setHistory] = useState<GovernanceRuleHistoryResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [fromVersion, setFromVersion] = useState("");
  const [toVersion, setToVersion] = useState("");
  const [rollingBackId, setRollingBackId] = useState<number | null>(null);

  const loadVersionsList = useCallback(async () => {
    setListLoading(true);
    try {
      const params: Record<string, any> = { page, page_size: pageSize };
      if (selectedClientId) params.client = selectedClientId;
      if (search.trim()) params.search = search.trim();
      if (entityFilter) params.entityType = entityFilter;
      const res = await getGovernanceRuleVersionsListApi(params);
      setVersionsList(res.results || []);
      setTotalCount(res.count || 0);
    } catch (err) {
      toast.error(extractApiError(err, "Failed to load rule version activity"));
    } finally {
      setListLoading(false);
    }
  }, [page, selectedClientId, search, entityFilter]);

  useEffect(() => {
    loadVersionsList();
  }, [loadVersionsList]);

  const loadSpecificHistory = async (
    targetType: GovernedEntityType,
    targetId: string,
    overrideFrom?: string,
    overrideTo?: string
  ) => {
    if (!targetId.trim()) {
      toast.error("Enter a Rule ID to inspect its version history");
      return;
    }
    setDetailLoading(true);
    setInspectTarget({ entityType: targetType, entityId: targetId.trim() });
    try {
      const f = overrideFrom ?? fromVersion;
      const t = overrideTo ?? toVersion;
      const params: { fromVersion?: number; toVersion?: number } = {};
      if (f) params.fromVersion = Number(f);
      if (t) params.toVersion = Number(t);
      const data = await getGovernanceRuleHistoryApi(targetType, targetId.trim(), params);
      setHistory(data);
    } catch (err) {
      toast.error(extractApiError(err, "Failed to load version history for this rule"));
    } finally {
      setDetailLoading(false);
    }
  };

  const handleBackToList = () => {
    setInspectTarget(null);
    setHistory(null);
    setFromVersion("");
    setToVersion("");
    loadVersionsList();
  };

  const handleRollbackToVersion = async (ver: GovernedRuleVersionDto) => {
    setRollingBackId(ver.id);
    try {
      const existing = await getGovernanceChangeRequestsApi({
        entityType: ver.entityType,
        entityId: ver.stableEntityId,
        page_size: 1,
      });
      const latestCr = existing.results?.[0];
      if (latestCr) {
        await rollbackGovernanceChangeRequestApi(latestCr.id, {
          targetVersionId: ver.id,
          comments: `Rollback to immutable v${ver.versionNo}`,
          autoSubmit: true,
        });
      } else {
        await createGovernanceChangeRequestApi({
          entityType: ver.entityType,
          entityId: ver.stableEntityId,
          clientScope: ver.clientScope ?? null,
          action: "UPDATE",
          proposedPayload: ver.immutableSnapshot,
          comments: `Rollback to immutable v${ver.versionNo}`,
          autoSubmit: true,
        });
      }
      toast.success(`Rollback request to v${ver.versionNo} submitted for approval`);
      if (inspectTarget) {
        loadSpecificHistory(inspectTarget.entityType, inspectTarget.entityId);
      }
    } catch (err) {
      toast.error(extractApiError(err, "Rollback request failed"));
    } finally {
      setRollingBackId(null);
    }
  };

  const versionOptions = [
    { value: "", label: "Select version..." },
    ...(history?.versions || []).map((v) => ({
      value: String(v.versionNo),
      label: `v${v.versionNo} (${v.snapshotHash.slice(0, 8)})`,
    })),
  ];

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  // VIEW 1: Specific Rule Detail & Diff View
  if (inspectTarget) {
    return (
      <div className="space-y-4">
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-3">
            <Button size="sm" variant="secondary" onClick={handleBackToList}>
              <ArrowLeft size={14} className="mr-1.5" /> Back to History List
            </Button>
            <div>
              <h3 className="text-sm font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                <History size={16} className="text-primary" />{" "}
                {getEntityLabel(inspectTarget.entityType)} #{inspectTarget.entityId}
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Timeline of revisions, field-level diffs, and rollback controls for this rule.
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => loadSpecificHistory(inspectTarget.entityType, inspectTarget.entityId)}
          >
            <RefreshCw size={14} className="mr-1.5" /> Refresh
          </Button>
        </div>

        {detailLoading && (
          <div className="py-12 flex justify-center">
            <LoadingSpinner />
          </div>
        )}

        {!detailLoading && history && (
          <div className="space-y-4">
            {history.versions.length >= 2 && (
              <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-3.5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
                <div className="text-xs font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
                  <GitCompare size={14} className="text-primary" /> Compare any two revisions:
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="w-36">
                    <Select
                      value={fromVersion}
                      onChange={(v) => setFromVersion(v)}
                      options={versionOptions}
                      placeholder="From v..."
                    />
                  </div>
                  <span className="text-xs text-gray-400">to</span>
                  <div className="w-36">
                    <Select
                      value={toVersion}
                      onChange={(v) => setToVersion(v)}
                      options={versionOptions}
                      placeholder="To v..."
                    />
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!fromVersion || !toVersion}
                    onClick={() =>
                      loadSpecificHistory(inspectTarget.entityType, inspectTarget.entityId)
                    }
                  >
                    Compare
                  </Button>
                </div>
              </div>
            )}

            {history.comparison && (
              <div className="bg-white dark:bg-gray-800 rounded-xl border border-primary/40 p-4 space-y-2 shadow-sm">
                <div className="text-xs font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                  <GitCompare size={14} className="text-primary" />
                  Diff: v{history.comparison.fromVersion} → v{history.comparison.toVersion}
                </div>
                <FieldDiffViewer diff={history.comparison.diff} />
              </div>
            )}

            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden shadow-sm">
              {history.versions.length === 0 ? (
                <div className="py-10 text-center text-xs text-gray-500">
                  No immutable versions recorded yet for this rule.
                </div>
              ) : (
                <div className="divide-y divide-gray-200 dark:divide-gray-700">
                  {history.versions.map((ver, idx) => {
                    const isLatest = idx === 0;
                    const prevVer = history.versions[idx + 1];
                    const diffs = getSnapshotDiff(
                      ver.immutableSnapshot,
                      prevVer?.immutableSnapshot
                    );
                    const isInitial = idx === history.versions.length - 1;

                    return (
                      <div key={ver.id} className="p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 dark:border-gray-700/60 pb-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-bold text-sm text-gray-900 dark:text-white">
                              v{ver.versionNo}
                            </span>
                            {isLatest && <StatusBadge status="ACTIVE" />}
                            {ver.isRollback && (
                              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300">
                                Rollback
                              </span>
                            )}
                            <span className="text-[11px] font-mono text-gray-400">
                              SHA-256: {ver.snapshotHash.slice(0, 16)}…
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] text-gray-500">
                              Activated {formatDateTime(ver.activatedAt || ver.createdAt)}
                              {ver.activatedBy__username ? ` by ${ver.activatedBy__username}` : ""}
                            </span>
                            {!isLatest && (
                              <Button
                                size="xs"
                                variant="secondary"
                                disabled={rollingBackId === ver.id}
                                onClick={() => handleRollbackToVersion(ver)}
                              >
                                <RotateCcw size={12} className="mr-1" />
                                {rollingBackId === ver.id ? "Submitting..." : "Roll Back Here"}
                              </Button>
                            )}
                          </div>
                        </div>

                        <CleanSnapshotCard
                          snapshot={ver.immutableSnapshot}
                          diffs={diffs}
                          isInitialVersion={isInitial}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // VIEW 2: Default All Rule Versions Activity Feed
  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 space-y-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-gray-900 dark:text-white flex items-center gap-2">
              <History size={16} className="text-primary" /> Rule Version History & Governance Registry
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Rule-by-rule governance inventory. Click "View History & Diff" to inspect its complete version timeline, side-by-side diffs, and rollback controls.
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={loadVersionsList}>
            <RefreshCw size={14} />
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="sm:col-span-2">
            <Input
              placeholder="Search rule name, rule ID, hash, or user..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div>
            <Select
              value={entityFilter}
              onChange={(val) => {
                setEntityFilter(val);
                setPage(1);
              }}
              options={[{ value: "", label: "All Rule Types" }, ...GOVERNED_ENTITY_OPTIONS]}
            />
          </div>
          <div className="flex gap-2">
            <Input
              placeholder="Jump to ID (e.g. 1)"
              value={entityIdInput}
              onChange={(e) => setEntityIdInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && entityIdInput.trim()) {
                  loadSpecificHistory(
                    (entityFilter as GovernedEntityType) || "MESSAGE_FILTER_RULE",
                    entityIdInput
                  );
                }
              }}
            />
            <Button
              size="sm"
              variant="primary"
              disabled={!entityIdInput.trim()}
              onClick={() =>
                loadSpecificHistory(
                  (entityFilter as GovernedEntityType) || "MESSAGE_FILTER_RULE",
                  entityIdInput
                )
              }
            >
              <Search size={14} />
            </Button>
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden shadow-sm">
        {listLoading ? (
          <div className="py-12 flex justify-center">
            <LoadingSpinner />
          </div>
        ) : versionsList.length === 0 ? (
          <div className="py-12 text-center text-xs text-gray-500 dark:text-gray-400">
            No governed rules found matching current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-gray-50 dark:bg-gray-900/50 text-gray-600 dark:text-gray-300 font-semibold border-b border-gray-200 dark:border-gray-700">
                <tr>
                  <th className="py-3 px-4">Rule Name</th>
                  <th className="py-3 px-4">Rule Type</th>
                  <th className="py-3 px-4">Rule ID</th>
                  <th className="py-3 px-4">Client Scope</th>
                  <th className="py-3 px-4">Current Version</th>
                  <th className="py-3 px-4">Total Revisions</th>
                  <th className="py-3 px-4">Last Modified</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                {versionsList.map((ver) => (
                  <tr
                    key={ver.id}
                    className="hover:bg-gray-50/70 dark:hover:bg-gray-700/40 transition-colors"
                  >
                    <td className="py-3 px-4 font-semibold text-gray-900 dark:text-white">
                      {ver.ruleName || `#${ver.stableEntityId}`}
                    </td>
                    <td className="py-3 px-4 text-gray-600 dark:text-gray-300">
                      <span className="px-2 py-0.5 rounded-full text-[11px] bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-200">
                        {ver.entityTypeDisplay || getEntityLabel(ver.entityType)}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-gray-500">#{ver.stableEntityId}</td>
                    <td className="py-3 px-4 text-gray-700 dark:text-gray-300">
                      {ver.clientScope__name ? (
                        <span className="font-medium text-gray-900 dark:text-white">
                          {ver.clientScope__name}
                        </span>
                      ) : (
                        <span className="text-gray-400 italic">Global</span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
                      <span>v{ver.versionNo}</span>
                      <StatusBadge status="ACTIVE" />
                      {ver.isRollback && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300">
                          Rollback
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-gray-600 dark:text-gray-300">
                      <span className="font-medium text-gray-900 dark:text-white">
                        {ver.totalRevisions || ver.versionNo}
                      </span>{" "}
                      <span className="text-gray-400">
                        {(ver.totalRevisions || ver.versionNo) === 1 ? "revision" : "revisions"}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-gray-500 whitespace-nowrap">
                      <div>{formatDateTime(ver.activatedAt || ver.createdAt)}</div>
                      <div className="text-[11px] text-gray-400">
                        by {ver.activatedBy__username || ver.approvedBy__username || "System"}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Button
                        size="xs"
                        variant="secondary"
                        onClick={() => loadSpecificHistory(ver.entityType, ver.stableEntityId)}
                      >
                        <Eye size={12} className="mr-1" /> View History & Diff
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalCount > pageSize && (
          <div className="p-3 border-t border-gray-200 dark:border-gray-700 flex items-center justify-between text-xs text-gray-500">
            <div>
              Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, totalCount)} of{" "}
              {totalCount} versions
            </div>
            <div className="flex items-center gap-1">
              <Button
                size="xs"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft size={14} />
              </Button>
              <span className="px-2 font-medium">
                Page {page} of {totalPages}
              </span>
              <Button
                size="xs"
                variant="secondary"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                <ChevronRight size={14} />
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
