import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Eye } from "lucide-react";
import Input from "../../../components/ui/Input";
import Select from "../../../components/ui/Select";
import DataTable from "../../../components/ui/DataTable";
import FilterCard from "../../../components/ui/FilterCard";
import ContextMenu, { type ContextMenuItem } from "../../../components/ui/ContextMenu";
import { AuditEventDetailModal } from "../../../components/modals/Governance";
import {
  GOVERNED_ENTITY_OPTIONS,
  getGovernanceAuditEventsApi,
  type GovernanceAuditEventDto,
} from "../../../api/governanceApi/governanceApi";
import {
  StatusBadge,
  formatDateTime,
  getEntityLabel,
  notifyApiError,
} from "../governanceUiHelpers";

import { getDoubleTapProps } from "../../../utils/doubleTap";
interface AuditLogTabProps {
  selectedClientId: number | null;
}

interface ColumnDef {
  key: string;
  label: string;
}

const DEFAULT_AUDIT_COLUMNS: ColumnDef[] = [
  { key: "timestamp", label: "Timestamp" },
  { key: "actor", label: "Actor" },
  { key: "role", label: "Role" },
  { key: "source_ip", label: "Source IP" },
  { key: "action", label: "Action" },
  { key: "rule_type", label: "Rule Type" },
  { key: "target_id", label: "Target ID" },
  { key: "decision", label: "Decision" },
  { key: "hashes", label: "Hashes" },
  { key: "reason", label: "Reason" },
];

export const AuditLogTab: React.FC<AuditLogTabProps> = ({ selectedClientId }) => {
  const [events, setEvents] = useState<GovernanceAuditEventDto[]>([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [search, setSearch] = useState("");
  const [entityFilter, setEntityFilter] = useState("");
  const [decisionFilter, setDecisionFilter] = useState("");
  const [inspectEvent, setInspectEvent] = useState<GovernanceAuditEventDto | null>(null);

  const [contextMenuPos, setContextMenuPos] = useState<{ x: number; y: number } | null>(null);
  const [selectedRow, setSelectedRow] = useState<GovernanceAuditEventDto | null>(null);

  const [tableColumns, setTableColumns] = useState<ColumnDef[]>(() => {
    try {
      const saved = localStorage.getItem("governance_audit_log_cols_v3");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // fallback
    }
    return DEFAULT_AUDIT_COLUMNS;
  });

  useEffect(() => {
    localStorage.setItem("governance_audit_log_cols_v3", JSON.stringify(tableColumns));
  }, [tableColumns]);

  const [sortConfig, setSortConfig] = useState<{ key: string; direction: "asc" | "desc" } | null>(null);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, any> = { page, page_size: pageSize };
      if (selectedClientId) params.client = selectedClientId;
      if (search.trim()) params.search = search.trim();
      if (entityFilter) params.entityType = entityFilter;
      if (decisionFilter) params.decision = decisionFilter;
      const res = await getGovernanceAuditEventsApi(params);
      setEvents(res.results || []);
      setCount(res.count || 0);
    } catch (err) {
      notifyApiError(err, "Failed to load audit events");
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, selectedClientId, search, entityFilter, decisionFilter]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const handleClearFilters = () => {
    setSearch("");
    setEntityFilter("");
    setDecisionFilter("");
    setPage(1);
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

  const sortedEvents = useMemo(() => {
    if (!sortConfig) return events;
    return [...events].sort((a, b) => {
      let aVal: unknown;
      let bVal: unknown;
      switch (sortConfig.key) {
        case "timestamp":
          aVal = a.timestamp;
          bVal = b.timestamp;
          break;
        case "actor":
          aVal = a.actorUsername || "system";
          bVal = b.actorUsername || "system";
          break;
        case "role":
          aVal = a.actorRole || "";
          bVal = b.actorRole || "";
          break;
        case "source_ip":
          aVal = a.sourceIP || "";
          bVal = b.sourceIP || "";
          break;
        case "action":
          aVal = a.action;
          bVal = b.action;
          break;
        case "rule_type":
          aVal = getEntityLabel(a.entityType);
          bVal = getEntityLabel(b.entityType);
          break;
        case "target_id":
          aVal = a.targetId || "";
          bVal = b.targetId || "";
          break;
        case "decision":
          aVal = a.decision;
          bVal = b.decision;
          break;
        case "reason":
          aVal = a.reason || "";
          bVal = b.reason || "";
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
  }, [events, sortConfig]);

  const handleContextMenu = (e: React.MouseEvent, ev: GovernanceAuditEventDto) => {
    e.preventDefault();
    setContextMenuPos({ x: e.clientX, y: e.clientY });
    setSelectedRow(ev);
  };

  const menuItems: ContextMenuItem[] = selectedRow
    ? [
        {
          label: "View Audit Details",
          icon: <Eye size={16} />,
          onClick: () => setInspectEvent(selectedRow),
        },
      ]
    : [];

  const headers = useMemo(() => ["S.N.", ...tableColumns.map((c) => c.label)], [tableColumns]);

  const renderCell = (ev: GovernanceAuditEventDto, colKey: string) => {
    switch (colKey) {
      case "timestamp":
        return (
          <td
            key={colKey}
            className="px-4 py-3 text-sm font-semibold text-primary cursor-pointer hover:underline whitespace-nowrap"
            onClick={() => setInspectEvent(ev)}
          >
            {formatDateTime(ev.timestamp)}
          </td>
        );
      case "actor":
        return (
          <td key={colKey} className="px-4 py-3 text-sm font-medium text-text-primary dark:text-white whitespace-nowrap">
            {ev.actorUsername || "system"}
          </td>
        );
      case "role":
        return (
          <td key={colKey} className="px-4 py-3 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap">
            {ev.actorRole || "-"}
          </td>
        );
      case "source_ip":
        return (
          <td key={colKey} className="px-4 py-3 text-sm font-mono text-text-secondary dark:text-gray-300 whitespace-nowrap">
            {ev.sourceIP || "-"}
          </td>
        );
      case "action":
        return (
          <td key={colKey} className="px-4 py-3 text-sm font-mono font-medium text-text-primary dark:text-white whitespace-nowrap">
            {ev.action}
          </td>
        );
      case "rule_type":
        return (
          <td key={colKey} className="px-4 py-3 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap">
            {getEntityLabel(ev.entityType)}
          </td>
        );
      case "target_id":
        return (
          <td key={colKey} className="px-4 py-3 text-sm font-mono text-text-secondary dark:text-gray-300 whitespace-nowrap">
            #{ev.targetId || "N/A"}
          </td>
        );
      case "decision":
        return (
          <td key={colKey} className="px-4 py-3 whitespace-nowrap">
            <StatusBadge status={ev.decision} />
          </td>
        );
      case "hashes":
        return (
          <td key={colKey} className="px-4 py-3 text-sm font-mono text-text-secondary dark:text-gray-400 whitespace-nowrap">
            {ev.oldHash ? ev.oldHash.slice(0, 8) : "—"} →{" "}
            {ev.newHash ? ev.newHash.slice(0, 8) : "—"}
          </td>
        );
      case "reason":
        return (
          <td
            key={colKey}
            className="px-4 py-3 text-sm text-text-secondary dark:text-gray-300 max-w-xs truncate whitespace-nowrap"
            title={ev.reason || ""}
          >
            {ev.reason || "—"}
          </td>
        );
      default:
        return (
          <td key={colKey} className="px-4 py-3 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap">
            {String((ev as any)[colKey] ?? "-")}
          </td>
        );
    }
  };

  return (
    <div className="space-y-4" onClick={() => setContextMenuPos(null)}>
      <FilterCard
        onSearch={() => {
          setPage(1);
          loadEvents();
        }}
        onClear={handleClearFilters}
      >
        <Input
          label="Search"
          placeholder="Search actor, action, target..."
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
        <Select
          label="Decision"
          value={decisionFilter}
          onChange={(val) => {
            setDecisionFilter(val || "");
            setPage(1);
          }}
          options={[
            { value: "", label: "All Decisions" },
            { value: "ALLOW", label: "Allow" },
            { value: "DENY", label: "Deny" },
            { value: "INFO", label: "Info" },
          ]}
          placeholder="Select Decision"
        />
      </FilterCard>

      <DataTable
        serverSide={true}
        data={sortedEvents}
        totalItems={count}
        currentPage={page}
        rowsPerPage={pageSize}
        onPageChange={setPage}
        onRowsPerPageChange={(n) => {
          setPageSize(n);
          setPage(1);
        }}
        density="compact"
        isLoading={loading}
        headers={headers}
        storageKey="governance_audit_log_widths_v3"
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
        renderRow={(ev, index) => (
          <tr
            key={ev.id}
            onContextMenu={(e) => handleContextMenu(e, ev)}
            {...getDoubleTapProps((x, y) => handleContextMenu({ preventDefault: () => {}, clientX: x, clientY: y } as unknown as React.MouseEvent, ev))}
            onDoubleClick={() => setInspectEvent(ev)}
            className="hover:bg-gray-50 dark:hover:bg-gray-700 border-b border-gray-200 dark:border-gray-700 transition-colors cursor-context-menu"
          >
            <td className="px-4 py-3 text-sm text-text-primary dark:text-white whitespace-nowrap">
              {(page - 1) * pageSize + index + 1}
            </td>
            {tableColumns.map((col) => renderCell(ev, col.key))}
          </tr>
        )}
      />

      <ContextMenu
        position={contextMenuPos}
        items={menuItems}
        onClose={() => setContextMenuPos(null)}
      />

      <AuditEventDetailModal
        isOpen={Boolean(inspectEvent)}
        onClose={() => setInspectEvent(null)}
        event={inspectEvent}
      />
    </div>
  );
};
