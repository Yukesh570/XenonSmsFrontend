import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Code,
  GitCompare,
  History,
  RotateCcw,
} from "lucide-react";
import { toast } from "react-toastify";
import Button from "../../../components/ui/Button";
import Input from "../../../components/ui/Input";
import Select from "../../../components/ui/Select";
import TextArea from "../../../components/ui/TextArea";
import DataTable from "../../../components/ui/DataTable";
import FilterCard from "../../../components/ui/FilterCard";
import ContextMenu, { type ContextMenuItem } from "../../../components/ui/ContextMenu";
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
  formatDateTime,
  getEntityLabel,
  notifyApiError,
} from "../governanceUiHelpers";
import { usePagePermissions } from "../../../hooks/usePagePermissions";

import { getDoubleTapProps } from "../../../utils/doubleTap";
interface RuleHistoryTabProps {
  selectedClientId?: number | null;
}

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

const formatFieldValue = (val: any): string => {
  if (val === null || val === undefined) return "-";
  if (typeof val === "boolean") return val ? "Yes" : "No";
  if (typeof val === "object") return JSON.stringify(val);
  return String(val);
};

const CleanSnapshotCard: React.FC<{
  snapshot: Record<string, any>;
  diffs: { field: string; before: any; after: any }[];
}> = ({ snapshot, diffs }) => {
  const [showRawJson, setShowRawJson] = useState(false);

  const keyEntries = Object.entries(snapshot).filter(([key, val]) => {
    if (key.startsWith("_") || key === "compiledPatternHash") return false;
    return val !== null && val !== undefined && val !== "";
  });

  return (
    <div className="space-y-4">
      {diffs.length > 0 && (
        <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
          <legend className="text-sm font-semibold text-primary px-2">
            Modified Fields ({diffs.length})
          </legend>
          <div className="space-y-3">
            {diffs.map((d) => (
              <div
                key={d.field}
                className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end border border-gray-200 dark:border-gray-700 rounded-lg p-3 bg-gray-50/50 dark:bg-gray-800/40"
              >
                <Input
                  label="Field"
                  value={FIELD_LABELS[d.field] || d.field}
                  disabled
                />
                <Input
                  label="Previous Value"
                  value={formatFieldValue(d.before)}
                  disabled
                  className="font-mono"
                />
                <Input
                  label="New Value"
                  value={formatFieldValue(d.after)}
                  disabled
                  className="font-mono"
                />
              </div>
            ))}
          </div>
        </fieldset>
      )}

      <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
        <legend className="text-sm font-semibold text-primary px-2">
          Rule Configuration Snapshot
        </legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {keyEntries.map(([key, val]) => (
            <Input
              key={key}
              label={FIELD_LABELS[key] || key}
              value={formatFieldValue(val)}
              disabled
            />
          ))}
        </div>
      </fieldset>

      <div className="flex flex-col items-start gap-2">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => setShowRawJson(!showRawJson)}
          leftIcon={<Code size={14} />}
        >
          {showRawJson ? "Hide Raw JSON" : "View Raw JSON"}
        </Button>
        {showRawJson && (
          <div className="w-full">
            <TextArea
              label=""
              value={JSON.stringify(snapshot, null, 2)}
              disabled
              rows={8}
              className="font-mono"
            />
          </div>
        )}
      </div>
    </div>
  );
};

interface ColumnDef {
  key: string;
  label: string;
}

const DEFAULT_RULE_HISTORY_COLUMNS: ColumnDef[] = [
  { key: "name", label: "Rule Name" },
  { key: "entity_type", label: "Rule Type" },
  { key: "rule_id", label: "Rule ID" },
  { key: "client", label: "Client Scope" },
  { key: "version", label: "Current Version" },
  { key: "revisions", label: "Revisions" },
  { key: "modified_by", label: "Modified By" },
  { key: "last_modified", label: "Last Modified" },
];

export const RuleHistoryTab: React.FC<RuleHistoryTabProps> = ({ selectedClientId }) => {
  const { canCreate, canUpdate } = usePagePermissions();
  const canRollback = canCreate || canUpdate;
  const [versionsList, setVersionsList] = useState<GovernedRuleVersionListDto[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [listLoading, setListLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [search, setSearch] = useState("");
  const [entityFilter, setEntityFilter] = useState("");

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

  const [contextMenuPos, setContextMenuPos] = useState<{ x: number; y: number } | null>(null);
  const [selectedRow, setSelectedRow] = useState<GovernedRuleVersionListDto | null>(null);

  const [tableColumns, setTableColumns] = useState<ColumnDef[]>(() => {
    try {
      const saved = localStorage.getItem("governance_rule_history_cols_v3");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // fallback
    }
    return DEFAULT_RULE_HISTORY_COLUMNS;
  });

  useEffect(() => {
    localStorage.setItem("governance_rule_history_cols_v3", JSON.stringify(tableColumns));
  }, [tableColumns]);

  const [sortConfig, setSortConfig] = useState<{ key: string; direction: "asc" | "desc" } | null>(null);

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
      notifyApiError(err, "Failed to load rule version activity");
    } finally {
      setListLoading(false);
    }
  }, [page, pageSize, selectedClientId, search, entityFilter]);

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
      notifyApiError(err, "Failed to load version history for this rule");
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
    if (!canRollback) {
      toast.error("Action locked: No permission to rollback rules.");
      return;
    }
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
      notifyApiError(err, "Rollback request failed");
    } finally {
      setRollingBackId(null);
    }
  };

  const handleSort = (columnIndex: number) => {
    const colIndex = columnIndex - 1;
    if (colIndex >= 0 && colIndex < tableColumns.length) {
      const col = tableColumns[colIndex];
      setSortConfig((prev) => {
        if (prev && prev.key === col.key) {
          if (prev.direction === "asc") return { key: col.key, direction: "desc" };
          return null;
        }
        return { key: col.key, direction: "asc" };
      });
    }
  };

  const sortedList = useMemo(() => {
    if (!sortConfig) return versionsList;
    return [...versionsList].sort((a, b) => {
      let aVal: unknown;
      let bVal: unknown;
      switch (sortConfig.key) {
        case "name":
          aVal = a.ruleName || a.stableEntityId;
          bVal = b.ruleName || b.stableEntityId;
          break;
        case "entity_type":
          aVal = a.entityTypeDisplay || getEntityLabel(a.entityType);
          bVal = b.entityTypeDisplay || getEntityLabel(b.entityType);
          break;
        case "rule_id":
          aVal = Number(a.stableEntityId) || a.stableEntityId;
          bVal = Number(b.stableEntityId) || b.stableEntityId;
          break;
        case "client":
          aVal = a.clientScope__name || "";
          bVal = b.clientScope__name || "";
          break;
        case "version":
          aVal = a.versionNo;
          bVal = b.versionNo;
          break;
        case "revisions":
          aVal = a.totalRevisions;
          bVal = b.totalRevisions;
          break;
        case "modified_by":
          aVal = a.activatedBy__username || "";
          bVal = b.activatedBy__username || "";
          break;
        case "last_modified":
          aVal = a.createdAt;
          bVal = b.createdAt;
          break;
        default:
          aVal = (a as any)[sortConfig.key];
          bVal = (b as any)[sortConfig.key];
      }

      if (aVal === null || aVal === undefined) return 1;
      if (bVal === null || bVal === undefined) return -1;

      if (typeof aVal === "number" && typeof bVal === "number") {
        return sortConfig.direction === "asc" ? aVal - bVal : bVal - aVal;
      }
      return sortConfig.direction === "asc"
        ? String(aVal).localeCompare(String(bVal))
        : String(bVal).localeCompare(String(aVal));
    });
  }, [versionsList, sortConfig]);

  const handleContextMenu = (e: React.MouseEvent, ver: GovernedRuleVersionListDto) => {
    e.preventDefault();
    setContextMenuPos({ x: e.clientX, y: e.clientY });
    setSelectedRow(ver);
  };

  const menuItems: ContextMenuItem[] = selectedRow
    ? [
        {
          label: "View History & Diff",
          icon: <History size={16} />,
          onClick: () =>
            loadSpecificHistory(selectedRow.entityType, selectedRow.stableEntityId),
        },
      ]
    : [];

  const headers = useMemo(() => ["S.N.", ...tableColumns.map((c) => c.label)], [tableColumns]);

  const renderCell = (ver: GovernedRuleVersionListDto, colKey: string) => {
    switch (colKey) {
      case "name":
        return (
          <td
            key={colKey}
            className="px-4 py-3 text-sm font-semibold text-primary cursor-pointer hover:underline whitespace-nowrap"
            onClick={() => loadSpecificHistory(ver.entityType, ver.stableEntityId)}
          >
            {ver.ruleName || `#${ver.stableEntityId}`}
          </td>
        );
      case "entity_type":
        return (
          <td key={colKey} className="px-4 py-3 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap">
            {ver.entityTypeDisplay || getEntityLabel(ver.entityType)}
          </td>
        );
      case "rule_id":
        return (
          <td key={colKey} className="px-4 py-3 text-sm font-mono text-text-secondary dark:text-gray-300 whitespace-nowrap">
            #{ver.stableEntityId}
          </td>
        );
      case "client":
        return (
          <td key={colKey} className="px-4 py-3 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap">
            {ver.clientScope__name || "Global"}
          </td>
        );
      case "version":
        return (
          <td key={colKey} className="px-4 py-3 text-sm whitespace-nowrap">
            <span className="font-mono font-semibold text-text-primary dark:text-white mr-2">
              v{ver.versionNo}
            </span>
            <StatusBadge status="ACTIVE" />
          </td>
        );
      case "revisions":
        return (
          <td key={colKey} className="px-4 py-3 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap">
            {ver.totalRevisions ?? 1}
          </td>
        );
      case "modified_by":
        return (
          <td key={colKey} className="px-4 py-3 text-sm text-text-primary dark:text-white whitespace-nowrap">
            {ver.activatedBy__username || "-"}
          </td>
        );
      case "last_modified":
        return (
          <td key={colKey} className="px-4 py-3 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap">
            {formatDateTime(ver.createdAt)}
          </td>
        );
      default:
        return (
          <td key={colKey} className="px-4 py-3 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap">
            {String((ver as any)[colKey] ?? "-")}
          </td>
        );
    }
  };

  const versionOptions = [
    { value: "", label: "Select version..." },
    ...(history?.versions || []).map((v) => ({
      value: String(v.versionNo),
      label: `v${v.versionNo} (${v.snapshotHash.slice(0, 8)})`,
    })),
  ];

  // VIEW 1: Specific Rule Detail & Diff View
  if (inspectTarget) {
    return (
      <div className="space-y-4">
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-3">
            <Button size="sm" variant="secondary" onClick={handleBackToList} leftIcon={<ArrowLeft size={14} />}>
              Back
            </Button>
            <div>
              <h3 className="text-sm font-semibold text-text-primary dark:text-white">
                {getEntityLabel(inspectTarget.entityType)} #{inspectTarget.entityId}
              </h3>
              <p className="text-xs text-text-secondary dark:text-gray-400">
                Revision history and field comparison
              </p>
            </div>
          </div>

          {history && history.versions.length >= 2 && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-40">
                <Select
                  value={fromVersion}
                  onChange={(v) => setFromVersion(v)}
                  options={versionOptions}
                  placeholder="From version"
                />
              </div>
              <span className="text-xs text-text-secondary">to</span>
              <div className="w-40">
                <Select
                  value={toVersion}
                  onChange={(v) => setToVersion(v)}
                  options={versionOptions}
                  placeholder="To version"
                />
              </div>
              <Button
                size="sm"
                variant="primary"
                disabled={!fromVersion || !toVersion}
                leftIcon={<GitCompare size={14} />}
                onClick={() =>
                  loadSpecificHistory(inspectTarget.entityType, inspectTarget.entityId)
                }
              >
                Compare
              </Button>
            </div>
          )}
        </div>

        {detailLoading && (
          <div className="py-12 flex justify-center">
            <LoadingSpinner />
          </div>
        )}

        {!detailLoading && history && (
          <div className="space-y-4">
            {history.comparison && (
              <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 shadow-sm">
                <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
                  <legend className="text-sm font-semibold text-primary px-2">
                    Comparison: v{history.comparison.fromVersion} → v{history.comparison.toVersion}
                  </legend>
                  <FieldDiffViewer diff={history.comparison.diff} />
                </fieldset>
              </div>
            )}

            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden shadow-sm">
              {history.versions.length === 0 ? (
                <div className="py-10 text-center text-sm text-text-secondary">
                  No versions recorded for this rule.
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

                    return (
                      <div key={ver.id} className="p-4 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 dark:border-gray-700 pb-3">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <span className="font-mono font-bold text-sm text-text-primary dark:text-white">
                              v{ver.versionNo}
                            </span>
                            {isLatest && <StatusBadge status="ACTIVE" />}
                            {ver.isRollback && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300">
                                Rollback
                              </span>
                            )}
                            <span className="text-xs font-mono text-text-secondary dark:text-gray-400">
                              Hash: {ver.snapshotHash.slice(0, 16)}
                            </span>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="text-xs text-text-secondary dark:text-gray-400">
                              Activated {formatDateTime(ver.activatedAt || ver.createdAt)}
                              {ver.activatedBy__username ? ` by ${ver.activatedBy__username}` : ""}
                            </span>
                            {!isLatest && canRollback && (
                              <Button
                                size="sm"
                                variant="secondary"
                                disabled={rollingBackId === ver.id}
                                onClick={() => handleRollbackToVersion(ver)}
                                leftIcon={<RotateCcw size={13} />}
                              >
                                {rollingBackId === ver.id ? "Submitting..." : "Roll Back"}
                              </Button>
                            )}
                          </div>
                        </div>

                        <CleanSnapshotCard
                          snapshot={ver.immutableSnapshot}
                          diffs={diffs}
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
    <div className="space-y-4" onClick={() => setContextMenuPos(null)}>
      <FilterCard
        onSearch={() => {
          if (entityIdInput.trim()) {
            loadSpecificHistory(
              (entityFilter as GovernedEntityType) || "MESSAGE_FILTER_RULE",
              entityIdInput
            );
          } else {
            setPage(1);
            loadVersionsList();
          }
        }}
        onClear={() => {
          setSearch("");
          setEntityFilter("");
          setEntityIdInput("");
          setPage(1);
        }}
      >
        <Input
          label="Search"
          placeholder="Search rule name, hash, user..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <Select
          label="Rule Type"
          value={entityFilter}
          onChange={(val) => {
            setEntityFilter(val || "");
            setPage(1);
          }}
          options={[{ value: "", label: "All Rule Types" }, ...GOVERNED_ENTITY_OPTIONS]}
          placeholder="Select Rule Type"
        />
        <Input
          label="Rule ID"
          placeholder="Jump to ID (e.g. 1)"
          value={entityIdInput}
          onChange={(e) => setEntityIdInput(e.target.value)}
        />
      </FilterCard>

      <DataTable
        serverSide={true}
        data={sortedList}
        totalItems={totalCount}
        currentPage={page}
        rowsPerPage={pageSize}
        onPageChange={setPage}
        onRowsPerPageChange={(n) => {
          setPageSize(n);
          setPage(1);
        }}
        density="compact"
        isLoading={listLoading}
        headers={headers}
        storageKey="governance_rule_history_widths_v3"
        resizableColumns={true}
        onSort={handleSort}
        sortColumnIndex={
          sortConfig
            ? tableColumns.findIndex((c) => c.key === sortConfig.key) + 1
            : null
        }
        sortDirection={sortConfig?.direction || null}
        onReorderColumns={(fromIdx, toIdx) => {
          setTableColumns((prev) => {
            const next = [...prev];
            const [moved] = next.splice(fromIdx, 1);
            next.splice(toIdx, 0, moved);
            return next;
          });
        }}
        renderRow={(ver, index) => (
          <tr
            key={ver.id}
            onContextMenu={(e) => handleContextMenu(e, ver)}
            {...getDoubleTapProps((x, y) => handleContextMenu({ preventDefault: () => {}, clientX: x, clientY: y } as unknown as React.MouseEvent, ver))}
            onDoubleClick={() => loadSpecificHistory(ver.entityType, ver.stableEntityId)}
            className="hover:bg-gray-50 dark:hover:bg-gray-700 border-b border-gray-200 dark:border-gray-700 transition-colors cursor-context-menu"
          >
            <td className="px-4 py-3 text-sm text-text-primary dark:text-white whitespace-nowrap">
              {(page - 1) * pageSize + index + 1}
            </td>
            {tableColumns.map((col) => renderCell(ver, col.key))}
          </tr>
        )}
      />

      <ContextMenu
        position={contextMenuPos}
        items={menuItems}
        onClose={() => setContextMenuPos(null)}
      />
    </div>
  );
};
