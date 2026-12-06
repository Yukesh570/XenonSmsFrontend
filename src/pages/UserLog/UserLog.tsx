import React, { useState, useEffect } from "react";
import {
  Home,
  Smartphone,
  Tablet,
  Monitor,
} from "lucide-react";
import { NavLink } from "react-router-dom";
import { toast } from "react-toastify";
import {
  getUserInformationApi,
  getUserLogApi,
  type UserInformationData,
  type LoginHistoryItem,
} from "../../api/userLogApi/userLogApi";
import DataTable from "../../components/ui/DataTable";
import FilterCard from "../../components/ui/FilterCard";
import Input from "../../components/ui/Input";
import { formatDateTime } from "../../helper/dateFormatter";

interface LogItemWithId extends LoginHistoryItem {
  id: number;
}

interface ColumnConfig {
  key: string;
  label: string;
  render: (log: LogItemWithId) => React.ReactNode;
  filterKey?: string;
  isSearchable?: boolean;
  tableLabel?: string;
  type?: string;
}

const DEFAULT_TABLE_COLUMNS = ["username", "ipAddress", "browser", "device", "loggedAt"];

const getBaseLabel = (label: string) => (label ? label.split(" (")[0].trim() : "");

const getDeviceIcon = (device?: string) => {
  if (!device || device === "-") return null;
  const d = device.toLowerCase();
  if (d.includes("tab") || d.includes("ipad") || d.includes("tablet")) {
    return <Tablet size={14} className="text-gray-500 shrink-0" />;
  }
  if (d.includes("mobile") || d.includes("phone") || d.includes("iphone") || d.includes("android")) {
    return <Smartphone size={14} className="text-gray-500 shrink-0" />;
  }
  return <Monitor size={14} className="text-gray-500 shrink-0" />;
};

const UserLog: React.FC = () => {
  const [userData, setUserData] = useState<UserInformationData | null>(null);
  const [logs, setLogs] = useState<LogItemWithId[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(50);

  // Filter States
  const [ipFilter, setIpFilter] = useState("");
  const [browserFilter, setBrowserFilter] = useState("");
  const [deviceFilter, setDeviceFilter] = useState("");
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: "asc" | "desc" } | null>(null);

  // --- Column Order State & Persistence ---
  const [tableColumns, setTableColumns] = useState<string[]>(() => {
    const saved = localStorage.getItem("userlog_table_columns");
    if (!saved) return DEFAULT_TABLE_COLUMNS;
    try {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        const filtered = parsed.filter((k: string) => k !== "updatedAt");
        return filtered.includes("username") ? filtered : ["username", ...filtered];
      }
      return DEFAULT_TABLE_COLUMNS;
    } catch {
      return DEFAULT_TABLE_COLUMNS;
    }
  });

  useEffect(() => {
    localStorage.setItem("userlog_table_columns", JSON.stringify(tableColumns));
  }, [tableColumns]);

  // Column definitions for dynamic rendering & dragging
  const allColumns: ColumnConfig[] = [
    {
      key: "username",
      label: "Username",
      render: (log) => log.username || userData?.username || "-",
    },
    {
      key: "ipAddress",
      label: "IP Address",
      render: (log) => (
        <span className="font-mono text-sm text-text-secondary dark:text-gray-300">
          {log.ipAddress || "-"}
        </span>
      ),
    },
    {
      key: "browser",
      label: "Browser",
      render: (log) => log.browser || "-",
    },
    {
      key: "device",
      label: "Device",
      render: (log) => {
        const icon = getDeviceIcon(log.device);
        return (
          <div className="flex items-center gap-2">
            {icon}
            <span>{log.device || "-"}</span>
          </div>
        );
      },
    },
    {
      key: "loggedAt",
      label: "Logged At",
      render: (log) => (log.loggedAt ? formatDateTime(log.loggedAt) : "-"),
    },
  ];

  // Map columns according to custom reordered user preference
  const visibleTableFields = tableColumns
    .map((key) => allColumns.find((col) => col.key === key))
    .filter((col): col is ColumnConfig => Boolean(col));

  const headers = ["S.N.", ...visibleTableFields.map((col) => col.label)];

  // 1. Fetch User Profile
  useEffect(() => {
    const fetchUserInfo = async () => {
      try {
        const data = await getUserInformationApi();
        setUserData(data);
      } catch (error) {
        console.error("Profile fetch error:", error);
        toast.error("Failed to fetch user profile.");
      }
    };
    fetchUserInfo();
  }, []);

  // 2. Fetch User Logs
  const fetchUserLogs = async (overrideParams?: Record<string, string>) => {
    setIsLoading(true);
    try {
      const currentSearchParams = overrideParams || {
        ipAddress: ipFilter,
        browser: browserFilter,
        device: deviceFilter,
      };

      const cleanParams = Object.fromEntries(
        Object.entries(currentSearchParams).filter(([_, v]) => v !== "")
      );

      if (sortConfig) {
        const columnDef = allColumns.find((c: any) => c.key === sortConfig.key);
        let sortKey = sortConfig.key;
        if (columnDef && columnDef.filterKey) {
          sortKey = columnDef.filterKey.replace(/__(icontains|exact|range|gt_lt|gte|lte)$/, "");
        }
        cleanParams["ordering"] = sortConfig.direction === "desc" ? `-${sortKey}` : sortKey;
      }

      const response: any = await getUserLogApi(
        currentPage,
        rowsPerPage,
        cleanParams
      );

      let rawList: LoginHistoryItem[] = [];
      let totalCount = 0;

      if (Array.isArray(response)) {
        rawList = response;
        totalCount = response.length;
      } else if (response && Array.isArray(response.results)) {
        rawList = response.results;
        totalCount = response.count || 0;
      }

      if (rawList.length > 0) {
        const logsWithIds: LogItemWithId[] = rawList.map((item, index) => ({
          ...item,
          id: (currentPage - 1) * rowsPerPage + index + 1,
        }));
        setLogs(logsWithIds);
        setTotalItems(totalCount);
      } else {
        setLogs([]);
        setTotalItems(0);
      }
    } catch (error) {
      console.error("Log fetch error:", error);
      toast.error("Failed to fetch login history.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchUserLogs();
  }, [currentPage, rowsPerPage, sortConfig]);

  const handleSearch = () => {
    setCurrentPage(1);
    fetchUserLogs();
  };

  const handleClearFilters = () => {
    setIpFilter("");
    setBrowserFilter("");
    setDeviceFilter("");
    setCurrentPage(1);
    fetchUserLogs({ ipAddress: "", browser: "", device: "" });
  };

  const handleSort = (columnIndex: number) => {
    const colIndex = columnIndex - 1;
    if (colIndex >= 0 && colIndex < visibleTableFields.length) {
      const col = visibleTableFields[colIndex];
      setCurrentPage(1);
      setSortConfig((prev) => {
        if (prev?.key === col.key) {
          if (prev.direction === "asc") return { key: col.key, direction: "desc" };
          return null;
        }
        return { key: col.key, direction: "asc" };
      });
    }
  };

return (
    <div className="container mx-auto px-4 pb-6 sm:px-6 lg:px-8">
      <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-text-primary dark:text-white">
            User Log & Profile
          </h1>
          <p className="text-xs text-text-secondary dark:text-gray-400 mt-0.5">
            View user session logs, active logins, and profile details.
          </p>
        </div>
        <div className="flex items-center space-x-2 text-sm text-text-secondary">
          <Home size={16} className="text-gray-400" />
          <NavLink to="/dashboard" className="text-gray-400 hover:text-primary">
            Home
          </NavLink>
          <span>/</span>
          <span className="text-text-primary dark:text-white font-medium">User Log</span>
        </div>
      </div>

      <FilterCard onSearch={handleSearch} onClear={handleClearFilters}>
        <Input
          label={`Search ${getBaseLabel("IP Address")}`}
          value={ipFilter}
          onChange={(e) => setIpFilter(e.target.value)}
          placeholder="IP Address"
        />
        <Input
          label={`Search ${getBaseLabel("Browser")}`}
          value={browserFilter}
          onChange={(e) => setBrowserFilter(e.target.value)}
          placeholder="Chrome"
        />
        <Input
          label={`Search ${getBaseLabel("Device")}`}
          value={deviceFilter}
          onChange={(e) => setDeviceFilter(e.target.value)}
          placeholder="Mobile"
        />
      </FilterCard>

      <DataTable
        serverSide={true}
        data={logs}
        totalItems={totalItems}
        currentPage={currentPage}
        rowsPerPage={rowsPerPage}
        onPageChange={setCurrentPage}
        onRowsPerPageChange={setRowsPerPage}
        density="compact"
        headers={headers}
        isLoading={isLoading}
        onSort={handleSort}
        sortColumnIndex={sortConfig ? visibleTableFields.findIndex(c => c.key === sortConfig.key) + 1 : null}
        sortDirection={sortConfig?.direction || null}
        onReorderColumns={(fromIdx, toIdx) => {
          setTableColumns((prev) => {
            const validKeys = prev.filter(key => allColumns.some(c => c.key === key));
            const next = [...validKeys];
            const [moved] = next.splice(fromIdx, 1);
            next.splice(toIdx, 0, moved);
            return next;
          });
        }}
        renderRow={(log, index) => (
          <tr
            key={log.id}
            className="hover:bg-gray-50 dark:hover:bg-gray-700 border-b border-gray-200 dark:border-gray-700 transition-colors"
          >
            <td className="px-4 py-4 text-sm text-text-primary dark:text-white">
              {(currentPage - 1) * rowsPerPage + index + 1}
            </td>
            {visibleTableFields.map((col) => (
              <td
                key={col.key}
                className="px-4 py-4 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap"
              >
                {col.render(log)}
              </td>
            ))}
          </tr>
        )}
      />
    </div>
  );
};

export default UserLog;