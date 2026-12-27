import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Eye } from "lucide-react";
import Input from "../../../components/ui/Input";
import Select from "../../../components/ui/Select";
import DataTable from "../../../components/ui/DataTable";
import FilterCard from "../../../components/ui/FilterCard";
import ContextMenu, { type ContextMenuItem } from "../../../components/ui/ContextMenu";
import { ChangeRequestDetailModal } from "../../../components/modals/Governance";
import {
  GOVERNED_ENTITY_OPTIONS,
  getGovernanceChangeRequestsApi,
  type GovernanceChangeRequestDto,
} from "../../../api/governanceApi/governanceApi";
import {
  RiskBadge,
  StatusBadge,
  formatDateTime,
  getEntityLabel,
  notifyApiError,
} from "../governanceUiHelpers";

import { getDoubleTapProps } from "../../../utils/doubleTap";
interface ApprovalQueueTabProps {
  selectedClientId: number | null;
}

const STATUS_OPTIONS = [
  { value: "PENDING_APPROVAL", label: "Pending Approval" },
  { value: "ACTIVE_OR_APPROVED", label: "Active / Approved" },
  { value: "", label: "All Statuses" },
  { value: "DRAFT", label: "Draft" },
  { value: "SCHEDULED", label: "Scheduled" },
  { value: "REJECTED", label: "Rejected" },
  { value: "CANCELLED", label: "Cancelled" },
];

const RISK_OPTIONS = [
  { value: "", label: "All Risk Levels" },
  { value: "LOW", label: "Low" },
  { value: "HIGH", label: "High" },
];

interface ColumnDef {
  key: string;
  label: string;
}

const DEFAULT_COLUMNS: ColumnDef[] = [
  { key: "ticket", label: "Ticket" },
  { key: "action", label: "Action" },
  { key: "rule_name", label: "Rule Name" },
  { key: "rule_type", label: "Rule Type" },
  { key: "target_id", label: "Target ID" },
  { key: "version", label: "Base Ver" },
  { key: "client", label: "Client" },
  { key: "requester", label: "Requester" },
  { key: "risk", label: "Risk" },
  { key: "approvals", label: "Approvals" },
  { key: "status", label: "Status" },
  { key: "updated", label: "Updated" },
];

export const ApprovalQueueTab: React.FC<ApprovalQueueTabProps> = ({
  selectedClientId,
}) => {
  const [items, setItems] = useState<GovernanceChangeRequestDto[]>([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [statusFilter, setStatusFilter] = useState("PENDING_APPROVAL");
  const [riskFilter, setRiskFilter] = useState("");
  const [entityFilter, setEntityFilter] = useState("");
  const [search, setSearch] = useState("");

  const [inspectItem, setInspectItem] = useState<GovernanceChangeRequestDto | null>(null);
  const [contextMenuPos, setContextMenuPos] = useState<{ x: number; y: number } | null>(null);
  const [selectedRow, setSelectedRow] = useState<GovernanceChangeRequestDto | null>(null);

  const [tableColumns, setTableColumns] = useState<ColumnDef[]>(() => {
    try {
      const saved = localStorage.getItem("governance_approval_queue_cols_v3");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // fallback
    }
    return DEFAULT_COLUMNS;
  });

  useEffect(() => {
    localStorage.setItem("governance_approval_queue_cols_v3", JSON.stringify(tableColumns));
  }, [tableColumns]);

  const [sortConfig, setSortConfig] = useState<{ key: string; direction: "asc" | "desc" } | null>(null);

  const fetchQueue = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, any> = { page, page_size: pageSize };
      if (statusFilter) params.status = statusFilter;
      if (riskFilter) params.riskLevel = riskFilter;
      if (entityFilter) params.entityType = entityFilter;
      if (selectedClientId) params.client = selectedClientId;
      if (search.trim()) params.search = search.trim();
      const res = await getGovernanceChangeRequestsApi(params);
      setItems(res.results || []);
      setCount(res.count || 0);
    } catch (err) {
      notifyApiError(err, "Failed to load change requests");
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, statusFilter, riskFilter, entityFilter, selectedClientId, search]);

  useEffect(() => {
    fetchQueue();
  }, [fetchQueue]);

  const handleClearFilters = () => {
    setSearch("");
    setStatusFilter("PENDING_APPROVAL");
    setRiskFilter("");
    setEntityFilter("");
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

  const sortedItems = useMemo(() => {
    if (!sortConfig) return items;
    return [...items].sort((a, b) => {
      let aVal: unknown;
      let bVal: unknown;
      switch (sortConfig.key) {
        case "ticket":
          aVal = a.id;
          bVal = b.id;
          break;
        case "action":
          aVal = a.action;
          bVal = b.action;
          break;
        case "rule_name":
          aVal = a.ruleName || getEntityLabel(a.entityType);
          bVal = b.ruleName || getEntityLabel(b.entityType);
          break;
        case "rule_type":
          aVal = a.entityTypeDisplay || getEntityLabel(a.entityType);
          bVal = b.entityTypeDisplay || getEntityLabel(b.entityType);
          break;
        case "target_id":
          aVal = a.entityId || "";
          bVal = b.entityId || "";
          break;
        case "version":
          aVal = a.baseVersionNo;
          bVal = b.baseVersionNo;
          break;
        case "client":
          aVal = a.clientScope__name || "";
          bVal = b.clientScope__name || "";
          break;
        case "requester":
          aVal = a.requester__username || "";
          bVal = b.requester__username || "";
          break;
        case "risk":
          aVal = a.riskLevel;
          bVal = b.riskLevel;
          break;
        case "approvals":
          aVal = a.approvedCount;
          bVal = b.approvedCount;
          break;
        case "status":
          aVal = a.status;
          bVal = b.status;
          break;
        case "updated":
          aVal = a.updatedAt;
          bVal = b.updatedAt;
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
  }, [items, sortConfig]);

  const handleContextMenu = (e: React.MouseEvent, req: GovernanceChangeRequestDto) => {
    e.preventDefault();
    setContextMenuPos({ x: e.clientX, y: e.clientY });
    setSelectedRow(req);
  };

  const menuItems: ContextMenuItem[] = selectedRow
    ? [
        {
          label: "Inspect Request",
          icon: <Eye size={16} />,
          onClick: () => setInspectItem(selectedRow),
        },
      ]
    : [];

  const headers = useMemo(() => ["S.N.", ...tableColumns.map((c) => c.label)], [tableColumns]);

  const renderCell = (req: GovernanceChangeRequestDto, colKey: string) => {
    switch (colKey) {
      case "ticket":
        return (
          <td
            key={colKey}
            className="px-4 py-3 text-sm font-mono font-semibold text-primary cursor-pointer hover:underline whitespace-nowrap"
            onClick={() => setInspectItem(req)}
          >
            #{req.id}
          </td>
        );
      case "action":
        return (
          <td key={colKey} className="px-4 py-3 text-sm font-medium text-text-primary dark:text-white whitespace-nowrap">
            {req.action}
          </td>
        );
      case "rule_name":
        return (
          <td
            key={colKey}
            className="px-4 py-3 text-sm font-semibold text-primary cursor-pointer hover:underline whitespace-nowrap"
            onClick={() => setInspectItem(req)}
          >
            {req.ruleName || getEntityLabel(req.entityType)}
          </td>
        );
      case "rule_type":
        return (
          <td key={colKey} className="px-4 py-3 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap">
            {req.entityTypeDisplay || getEntityLabel(req.entityType)}
          </td>
        );
      case "target_id":
        return (
          <td key={colKey} className="px-4 py-3 text-sm font-mono text-text-secondary dark:text-gray-300 whitespace-nowrap">
            #{req.entityId || "NEW"}
          </td>
        );
      case "version":
        return (
          <td key={colKey} className="px-4 py-3 text-sm font-mono text-text-secondary dark:text-gray-300 whitespace-nowrap">
            v{req.baseVersionNo}
          </td>
        );
      case "client":
        return (
          <td key={colKey} className="px-4 py-3 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap">
            {req.clientScope__name || (req.clientScope ? `#${req.clientScope}` : "Global")}
          </td>
        );
      case "requester":
        return (
          <td key={colKey} className="px-4 py-3 text-sm text-text-primary dark:text-white whitespace-nowrap">
            {req.requester__username || "-"}
          </td>
        );
      case "risk":
        return (
          <td key={colKey} className="px-4 py-3 whitespace-nowrap">
            <RiskBadge risk={req.riskLevel} />
          </td>
        );
      case "approvals":
        return (
          <td key={colKey} className="px-4 py-3 text-sm font-mono text-text-secondary dark:text-gray-300 whitespace-nowrap">
            {req.approvedCount}/{req.requiredApprovals}
          </td>
        );
      case "status":
        return (
          <td key={colKey} className="px-4 py-3 whitespace-nowrap">
            <StatusBadge status={req.status} />
          </td>
        );
      case "updated":
        return (
          <td key={colKey} className="px-4 py-3 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap">
            {formatDateTime(req.updatedAt)}
          </td>
        );
      default:
        return (
          <td key={colKey} className="px-4 py-3 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap">
            {String((req as any)[colKey] ?? "-")}
          </td>
        );
    }
  };

  return (
    <div className="space-y-4" onClick={() => setContextMenuPos(null)}>
      <FilterCard
        onSearch={() => {
          setPage(1);
          fetchQueue();
        }}
        onClear={handleClearFilters}
      >
        <Input
          label="Search"
          placeholder="Search ID, requester..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <Select
          label="Status"
          value={statusFilter}
          onChange={(val) => {
            setStatusFilter(val || "");
            setPage(1);
          }}
          options={STATUS_OPTIONS}
          placeholder="Select Status"
        />
        <Select
          label="Risk Level"
          value={riskFilter}
          onChange={(val) => {
            setRiskFilter(val || "");
            setPage(1);
          }}
          options={RISK_OPTIONS}
          placeholder="Select Risk Level"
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
      </FilterCard>

      <DataTable
        serverSide={true}
        data={sortedItems}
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
        storageKey="governance_approval_queue_widths_v3"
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
        renderRow={(req, index) => (
          <tr
            key={req.id}
            onContextMenu={(e) => handleContextMenu(e, req)}
            {...getDoubleTapProps((x, y) => handleContextMenu({ preventDefault: () => {}, clientX: x, clientY: y } as unknown as React.MouseEvent, req))}
            onDoubleClick={() => setInspectItem(req)}
            className="hover:bg-gray-50 dark:hover:bg-gray-700 border-b border-gray-200 dark:border-gray-700 transition-colors cursor-context-menu"
          >
            <td className="px-4 py-3 text-sm text-text-primary dark:text-white whitespace-nowrap">
              {(page - 1) * pageSize + index + 1}
            </td>
            {tableColumns.map((col) => renderCell(req, col.key))}
          </tr>
        )}
      />

      <ContextMenu
        position={contextMenuPos}
        items={menuItems}
        onClose={() => setContextMenuPos(null)}
      />

      <ChangeRequestDetailModal
        isOpen={Boolean(inspectItem)}
        onClose={() => setInspectItem(null)}
        changeRequest={inspectItem}
        onUpdated={(updated) => {
          setInspectItem(updated);
          fetchQueue();
        }}
      />
    </div>
  );
};
