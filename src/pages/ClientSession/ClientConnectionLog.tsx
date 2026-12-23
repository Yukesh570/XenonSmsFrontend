import React, { useState, useEffect, useRef } from "react";
import { Home, Eye } from "lucide-react";
import { NavLink } from "react-router-dom";
import { toast } from "react-toastify";
import {
  getClientConnectionLogsApi,
  type ClientConnectionLogData,
} from "../../api/clientSessionApi/clientConnectionLogApi";
import Input from "../../components/ui/Input";
import Select from "../../components/ui/Select";
import DatePicker from "../../components/ui/DatePicker";
import DataTable from "../../components/ui/DataTable";
import FilterCard from "../../components/ui/FilterCard";
import AdvancedFilter, {
  type FilterColumn,
} from "../../components/ui/AdvancedFilter";
import ContextMenu, {
  type ContextMenuItem,
} from "../../components/ui/ContextMenu";
import Modal from "../../components/ui/Modal";
import Button from "../../components/ui/Button";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { formatDateTime } from "../../helper/dateFormatter";

interface Option {
  label: string;
  value: string;
}

interface ColumnConfig extends FilterColumn {
  render?: (data: ClientConnectionLogData) => React.ReactNode;
  filterKey?: string;
  isSearchOnly?: boolean;
  isSearchable?: boolean;
  tableLabel?: string;
  options?: Option[];
}

const formatLocalDate = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const parseLocalDate = (dateStr?: string): Date | null => {
  if (!dateStr) return null;
  const parts = dateStr.split("-").map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
};

const OUTCOME_OPTIONS: Option[] = [
  { label: "Failed", value: "FAILED" },
  { label: "Success", value: "SUCCESS" },
];

const FAILURE_CODE_OPTIONS: Option[] = [
  { label: "Invalid Credentials", value: "INVALID_CREDENTIALS" },
  { label: "IP Not Whitelisted", value: "IP_NOT_WHITELISTED" },
  { label: "Account Suspended", value: "ACCOUNT_SUSPENDED" },
  { label: "Account Inactive", value: "ACCOUNT_INACTIVE" },
  { label: "Channel Disabled", value: "CHANNEL_DISABLED" },
  { label: "Max Sessions Exceeded", value: "MAX_SESSIONS_EXCEEDED" },
  { label: "Invalid PDU", value: "INVALID_PDU" },
  { label: "Disconnected Before Bind", value: "DISCONNECTED_BEFORE_BIND" },
  { label: "Unauthenticated Submit", value: "UNAUTHENTICATED_SUBMIT" },
  { label: "System Error", value: "SYSTEM_ERROR" },
];

const DEFAULT_SEARCH_COLUMNS = [
  "systemId",
  "remoteIp",
  "outcome",
  "failureCode",
  "lastAttemptAt__gt_lt",
];

const DEFAULT_TABLE_COLUMNS = [
  "systemId",
  "clientName",
  "companyName",
  "remoteIp",
  "bindType",
  "outcome",
  "failureCode",
  "failureReason",
  "attemptCount",
  "lastAttemptAt",
];

const getBaseLabel = (label: string) =>
  label ? label.split(" (")[0].trim() : "";

const ClientConnectionLog: React.FC = () => {
  const [data, setData] = useState<ClientConnectionLogData[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  const [selectedLog, setSelectedLog] =
    useState<ClientConnectionLogData | null>(null);
  const [viewLog, setViewLog] = useState<ClientConnectionLogData | null>(null);
  const [contextMenuPos, setContextMenuPos] = useState<{
    x: number;
    y: number;
  } | null>(null);

  const [searchColumns, setSearchColumns] = useState<string[]>(() => {
    const saved = localStorage.getItem("clientconnectionlog_search_columns_v1");
    if (!saved) return DEFAULT_SEARCH_COLUMNS;
    try {
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) ? parsed : DEFAULT_SEARCH_COLUMNS;
    } catch {
      return DEFAULT_SEARCH_COLUMNS;
    }
  });

  useEffect(() => {
    localStorage.setItem(
      "clientconnectionlog_search_columns_v1",
      JSON.stringify(searchColumns)
    );
  }, [searchColumns]);

  const [tableColumns, setTableColumns] = useState<string[]>(() => {
    const saved = localStorage.getItem("clientconnectionlog_table_columns_v1");
    if (!saved) return DEFAULT_TABLE_COLUMNS;
    try {
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) ? parsed : DEFAULT_TABLE_COLUMNS;
    } catch {
      return DEFAULT_TABLE_COLUMNS;
    }
  });

  useEffect(() => {
    localStorage.setItem(
      "clientconnectionlog_table_columns_v1",
      JSON.stringify(tableColumns)
    );
  }, [tableColumns]);

  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [sortConfig, setSortConfig] = useState<{
    key: string;
    direction: "asc" | "desc";
  } | null>(null);

  const [rowsPerPage, setRowsPerPage] = useState(50);
  const [currentPage, setCurrentPage] = useState(1);
  const abortControllerRef = useRef<AbortController | null>(null);

  const allColumns: ColumnConfig[] = [
    {
      key: "systemId",
      label: "System ID",
      type: "text",
      filterKey: "systemId__icontains",
      render: (row) => (
        <span className="font-mono text-xs font-medium text-text-primary dark:text-white">
          {row.systemId || "-"}
        </span>
      ),
    },
    {
      key: "clientName",
      label: "Client",
      type: "text",
      filterKey: "client__name__icontains",
      render: (row) => row.clientName || "-",
    },
    {
      key: "companyName",
      label: "Company",
      type: "text",
      filterKey: "client__company__name__icontains",
      render: (row) => row.companyName || "-",
    },
    {
      key: "remoteIp",
      label: "Remote IP",
      type: "text",
      filterKey: "remoteIp__icontains",
      render: (row) => (
        <span className="font-mono text-xs text-text-secondary dark:text-gray-300">
          {row.remoteIp}
          {row.remotePort ? `:${row.remotePort}` : ""}
        </span>
      ),
    },
    {
      key: "remoteHost",
      label: "Remote Host",
      type: "text",
      filterKey: "remoteHost__icontains",
      render: (row) => row.remoteHost || "-",
    },
    {
      key: "bindType",
      label: "Bind Type",
      type: "text",
      filterKey: "bindType__icontains",
      render: (row) => row.bindType || "-",
    },
    {
      key: "outcome",
      label: "Outcome",
      type: "text",
      options: OUTCOME_OPTIONS,
      filterKey: "outcome",
      render: (row) => (
        <StatusBadge
          status={row.outcome === "SUCCESS" ? "DELIVERED" : "FAILED"}
          customText={row.outcome}
        />
      ),
    },
    {
      key: "failureCode",
      label: "Failure Code",
      type: "text",
      options: FAILURE_CODE_OPTIONS,
      filterKey: "failureCode",
      render: (row) =>
        row.failureCode ? (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-mono bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300">
            {row.failureCode}
          </span>
        ) : (
          "-"
        ),
    },
    {
      key: "failureReason",
      label: "Reason",
      type: "text",
      filterKey: "failureReason__icontains",
      render: (row) => (
        <div
          className="max-w-[280px] sm:max-w-[380px] truncate text-xs text-text-secondary dark:text-gray-300"
          title={row.failureReason || ""}
        >
          {row.failureReason || "-"}
        </div>
      ),
    },
    {
      key: "attemptCount",
      label: "Attempts",
      isSearchable: false,
      type: "number",
      render: (row) =>
        row.attemptCount > 1 ? (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
            {row.attemptCount}x
          </span>
        ) : (
          <span>1</span>
        ),
    },
    {
      key: "smppStatus",
      label: "SMPP Status",
      isSearchable: false,
      type: "text",
      render: (row) => (
        <span className="font-mono text-xs">{row.smppStatus || "-"}</span>
      ),
    },
    {
      key: "instanceId",
      label: "Instance ID",
      type: "text",
      filterKey: "instanceId__icontains",
      render: (row) => row.instanceId || "-",
    },
    {
      key: "lastAttemptAt",
      label: "Last Attempt",
      isSearchable: false,
      tableLabel: "Last Attempt",
      type: "date",
      filterKey: "lastAttemptAt",
      render: (row) =>
        row.lastAttemptAt ? formatDateTime(row.lastAttemptAt) : "-",
    },
    {
      key: "lastAttemptAt__gt_lt",
      label: "Last Attempt (From / To)",
      type: "date_gt_lt",
      filterKey: "lastAttemptAt",
      isSearchOnly: true,
    },
  ];

  const searchableColumns = allColumns.filter(
    (col) => col.isSearchable !== false
  );
  const visibleSearchFields = searchableColumns.filter((col) =>
    searchColumns.includes(col.key)
  );
  const visibleTableFields = tableColumns
    .map((key) => allColumns.find((col) => col.key === key))
    .filter((col): col is ColumnConfig => Boolean(col));
  const tableFilterColumns = allColumns
    .filter((c) => !c.isSearchOnly)
    .map((c) => ({ key: c.key, label: c.tableLabel || c.label, type: c.type }));

  const handleFilterChange = (key: string, value: string) => {
    setFilterValues((prev) => ({ ...prev, [key]: value }));
  };

  const fetchData = async (filters: Record<string, string> | null = null) => {
    if (abortControllerRef.current) abortControllerRef.current.abort();
    const newController = new AbortController();
    abortControllerRef.current = newController;
    setIsLoading(true);

    try {
      const activeFilters = filters || filterValues;
      const params: Record<string, string> = {};

      searchColumns.forEach((key) => {
        const value = activeFilters[key];
        if (!value) return;
        const col = allColumns.find((c) => c.key === key);
        if (col?.type === "date_gt_lt") {
          const baseKey = (col.filterKey || key)
            .replace(/__gt_lt$/, "")
            .replace(/__exact$/, "")
            .replace(/__range$/, "");
          const [gt, lt] = value.split(",");
          if (gt) params[`${baseKey}__gte`] = `${gt}T00:00:00`;
          if (lt) params[`${baseKey}__lte`] = `${lt}T23:59:59`;
        } else {
          params[col?.filterKey || key] = value;
        }
      });

      if (sortConfig) {
        const col = allColumns.find((c) => c.key === sortConfig.key);
        let sortKey = sortConfig.key;
        if (col?.filterKey) {
          sortKey = col.filterKey.replace(
            /__(icontains|exact|range|gt_lt|gte|lte)$/,
            ""
          );
        }
        params["ordering"] =
          sortConfig.direction === "desc" ? `-${sortKey}` : sortKey;
      }

      const res = await getClientConnectionLogsApi(
        currentPage,
        rowsPerPage,
        params
      );
      if (newController.signal.aborted) return;
      if (res && Array.isArray(res.results)) {
        setData(res.results);
        setTotalItems(res.count || 0);
      } else {
        setData([]);
        setTotalItems(0);
      }
    } catch (err: any) {
      if (err?.name !== "AbortError") {
        console.error("Failed to fetch connection logs:", err);
        toast.error("Failed to load connection logs.");
      }
    } finally {
      if (abortControllerRef.current === newController) setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    return () => {
      if (abortControllerRef.current) abortControllerRef.current.abort();
    };
  }, [currentPage, rowsPerPage, sortConfig]);

  const handleSearch = () => {
    setCurrentPage(1);
    fetchData();
  };

  const handleClearFilters = () => {
    setFilterValues({});
    setCurrentPage(1);
    fetchData({});
  };

  const handleSort = (columnIndex: number) => {
    const colIndex = columnIndex - 1;
    if (colIndex >= 0 && colIndex < visibleTableFields.length) {
      const col = visibleTableFields[colIndex];
      setCurrentPage(1);
      setSortConfig((prev) => {
        if (prev?.key === col.key) {
          if (prev.direction === "asc")
            return { key: col.key, direction: "desc" };
          return null;
        }
        return { key: col.key, direction: "asc" };
      });
    }
  };

  const menuItems: ContextMenuItem[] = selectedLog
    ? [
        {
          label: "View Connection Details",
          icon: <Eye size={16} />,
          onClick: () => setViewLog(selectedLog),
        },
      ]
    : [];

  const headers = [
    "S.N.",
    ...visibleTableFields.map((c) => c.tableLabel || c.label),
  ];

  return (
    <div
      className="container mx-auto px-4 pb-6 sm:px-6 lg:px-8"
      onClick={() => setContextMenuPos(null)}
    >
      <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <h1 className="text-2xl font-semibold text-text-primary dark:text-white mr-2">
            Connection Logs
          </h1>
          <div className="relative z-20 flex items-center gap-2">
            <AdvancedFilter
              columns={tableFilterColumns}
              selectedColumns={tableColumns}
              defaultColumns={DEFAULT_TABLE_COLUMNS}
              onFilter={setTableColumns}
              onClear={() => setTableColumns(DEFAULT_TABLE_COLUMNS)}
              buttonLabel="Columns"
              enableReorder={true}
            />
            <AdvancedFilter
              columns={searchableColumns}
              selectedColumns={searchColumns}
              defaultColumns={DEFAULT_SEARCH_COLUMNS}
              onFilter={(newCols) => {
                setSearchColumns(newCols);
                setFilterValues((prev) => {
                  const next = { ...prev };
                  Object.keys(next).forEach((k) => {
                    if (!newCols.includes(k)) delete next[k];
                  });
                  return next;
                });
              }}
              onClear={() => setSearchColumns(DEFAULT_SEARCH_COLUMNS)}
              isLoading={isLoading}
              buttonLabel="Search Fields"
            />
          </div>
        </div>
        <div className="flex items-center space-x-2 text-sm text-text-secondary">
          <Home size={16} className="text-gray-400" />
          <NavLink to="/dashboard" className="text-gray-400 hover:text-primary">
            Home
          </NavLink>
          <span>/</span>
          <span className="text-text-primary dark:text-white font-medium">
            Connection Logs
          </span>
        </div>
      </div>

      <FilterCard onSearch={handleSearch} onClear={handleClearFilters}>
        {visibleSearchFields.map((col) => {
          const baseLabel = getBaseLabel(col.label || "");
          if (col.options) {
            return (
              <Select
                key={col.key}
                label={`Search ${baseLabel}`}
                value={filterValues[col.key] || ""}
                onChange={(val) => handleFilterChange(col.key, val)}
                options={col.options}
                placeholder={`All ${baseLabel}`}
              />
            );
          }
          if (col.type === "date_gt_lt") {
            const [gtStr, ltStr] = (filterValues[col.key] || "").split(",");
            return (
              <React.Fragment key={col.key}>
                <DatePicker
                  label={`Search ${baseLabel} (From)`}
                  selected={parseLocalDate(gtStr)}
                  onChange={(val: Date | null) => {
                    const newGt = val ? formatLocalDate(val) : "";
                    const currentLt = ltStr || "";
                    handleFilterChange(
                      col.key,
                      newGt || currentLt ? `${newGt},${currentLt}` : ""
                    );
                  }}
                  placeholder="From"
                />
                <DatePicker
                  label={`Search ${baseLabel} (To)`}
                  selected={parseLocalDate(ltStr)}
                  onChange={(val: Date | null) => {
                    const newLt = val ? formatLocalDate(val) : "";
                    const currentGt = gtStr || "";
                    handleFilterChange(
                      col.key,
                      currentGt || newLt ? `${currentGt},${newLt}` : ""
                    );
                  }}
                  placeholder="To"
                />
              </React.Fragment>
            );
          }
          return (
            <Input
              key={col.key}
              label={`Search ${baseLabel}`}
              value={filterValues[col.key] || ""}
              onChange={(e) => handleFilterChange(col.key, e.target.value)}
              placeholder={baseLabel}
            />
          );
        })}
      </FilterCard>

      <DataTable
        serverSide={true}
        data={data}
        totalItems={totalItems}
        currentPage={currentPage}
        rowsPerPage={rowsPerPage}
        onPageChange={setCurrentPage}
        onRowsPerPageChange={setRowsPerPage}
        density="compact"
        headers={headers}
        isLoading={isLoading}
        onSort={handleSort}
        sortColumnIndex={
          sortConfig
            ? visibleTableFields.findIndex((c) => c.key === sortConfig.key) + 1
            : null
        }
        sortDirection={sortConfig?.direction || null}
        onReorderColumns={(fromIdx, toIdx) => {
          setTableColumns((prev) => {
            const validKeys = prev.filter((k) =>
              allColumns.some((c) => c.key === k)
            );
            const next = [...validKeys];
            const [moved] = next.splice(fromIdx, 1);
            next.splice(toIdx, 0, moved);
            return next;
          });
        }}
        renderRow={(row, index) => (
          <tr
            key={row.id}
            onClick={() => setViewLog(row)}
            onContextMenu={(e) => {
              e.preventDefault();
              setContextMenuPos({ x: e.clientX, y: e.clientY });
              setSelectedLog(row);
            }}
            className="hover:bg-gray-50 dark:hover:bg-gray-700 border-b border-gray-200 dark:border-gray-700 cursor-pointer transition-colors"
          >
            <td className="px-4 py-3 text-sm text-text-primary dark:text-white">
              {(currentPage - 1) * rowsPerPage + index + 1}
            </td>
            {visibleTableFields.map((col) => (
              <td
                key={col.key}
                className="px-4 py-3 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap"
              >
                {col.render ? col.render(row) : (row as any)[col.key] || "-"}
              </td>
            ))}
          </tr>
        )}
      />

      <ContextMenu
        position={contextMenuPos}
        items={menuItems}
        onClose={() => setContextMenuPos(null)}
      />

      <Modal
        isOpen={!!viewLog}
        onClose={() => setViewLog(null)}
        title="Connection Attempt Details"
        className="max-w-2xl"
      >
        {viewLog && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="text-xs text-text-secondary">Outcome</div>
                <div className="mt-1">
                  <StatusBadge
                    status={
                      viewLog.outcome === "SUCCESS" ? "DELIVERED" : "FAILED"
                    }
                    customText={viewLog.outcome}
                  />
                </div>
              </div>
              <div>
                <div className="text-xs text-text-secondary">Failure Code</div>
                <div className="mt-1 font-mono text-xs text-text-primary dark:text-white">
                  {viewLog.failureCode || "-"}
                </div>
              </div>
              <div>
                <div className="text-xs text-text-secondary">System ID</div>
                <div className="mt-1 font-mono text-xs text-text-primary dark:text-white">
                  {viewLog.systemId || "-"}
                </div>
              </div>
              <div>
                <div className="text-xs text-text-secondary">Bind Type</div>
                <div className="mt-1 text-text-primary dark:text-white">
                  {viewLog.bindType || "-"}
                </div>
              </div>
              <div>
                <div className="text-xs text-text-secondary">Client / Company</div>
                <div className="mt-1 text-text-primary dark:text-white">
                  {viewLog.clientName || "-"}
                  {viewLog.companyName ? ` (${viewLog.companyName})` : ""}
                </div>
              </div>
              <div>
                <div className="text-xs text-text-secondary">Remote IP & Port</div>
                <div className="mt-1 font-mono text-xs text-text-primary dark:text-white">
                  {viewLog.remoteIp}
                  {viewLog.remotePort ? `:${viewLog.remotePort}` : ""}
                </div>
              </div>
              <div>
                <div className="text-xs text-text-secondary">Remote Host</div>
                <div className="mt-1 font-mono text-xs text-text-primary dark:text-white break-all">
                  {viewLog.remoteHost || "-"}
                </div>
              </div>
              <div>
                <div className="text-xs text-text-secondary">
                  SMPP Status / Attempts
                </div>
                <div className="mt-1 font-mono text-xs text-text-primary dark:text-white">
                  {viewLog.smppStatus || "-"} ({viewLog.attemptCount}x)
                </div>
              </div>
              <div>
                <div className="text-xs text-text-secondary">Session ID</div>
                <div className="mt-1 font-mono text-xs text-text-primary dark:text-white break-all">
                  {viewLog.sessionId || "-"}
                </div>
              </div>
              <div>
                <div className="text-xs text-text-secondary">Server Instance</div>
                <div className="mt-1 font-mono text-xs text-text-primary dark:text-white">
                  {viewLog.instanceId || "-"}
                </div>
              </div>
              <div>
                <div className="text-xs text-text-secondary">First Attempt</div>
                <div className="mt-1 text-text-primary dark:text-white">
                  {viewLog.createdAt ? formatDateTime(viewLog.createdAt) : "-"}
                </div>
              </div>
              <div>
                <div className="text-xs text-text-secondary">Last Attempt</div>
                <div className="mt-1 text-text-primary dark:text-white">
                  {viewLog.lastAttemptAt
                    ? formatDateTime(viewLog.lastAttemptAt)
                    : "-"}
                </div>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
              <div className="text-xs font-medium text-text-secondary mb-1">
                Detailed Reason
              </div>
              <div className="text-sm text-text-primary dark:text-white break-words">
                {viewLog.failureReason || "-"}
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-gray-200 dark:border-gray-700">
              <Button variant="secondary" onClick={() => setViewLog(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default ClientConnectionLog;
