import React, { useState, useEffect, useRef } from "react";
import { Home, Check, CheckCheck } from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";
import { toast } from "react-toastify";

// --- API ---
import {
  getAlertIncidentsApi,
  acknowledgeAlertIncidentApi,
  resolveAlertIncidentApi,
  markAlertBellSeenApi,
  type AlertIncidentData,
} from "../../api/alertIncidentApi/alertIncidentApi";

// --- Components ---
import Button from "../../components/ui/Button";
import Input from "../../components/ui/Input";
import Select from "../../components/ui/Select";
import Modal from "../../components/ui/Modal";
import DataTable from "../../components/ui/DataTable";
import FilterCard from "../../components/ui/FilterCard";
import ViewButton from "../../components/ui/ViewButton";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { usePagePermissions } from "../../hooks/usePagePermissions";
import { formatDateTime } from "../../helper/dateFormatter";
import {
  SEVERITY_OPTIONS,
  INCIDENT_STATUS_OPTIONS,
  extractApiError,
} from "./notificationConstants";

const AlertIncidents: React.FC = () => {
  const { canUpdate } = usePagePermissions();

  const [dataList, setDataList] = useState<AlertIncidentData[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [actionId, setActionId] = useState<number | null>(null);
  const [viewData, setViewData] = useState<AlertIncidentData | null>(null);

  const location = useLocation();
  const moduleName = location.pathname.split("/").pop() || "incidents";
  const abortControllerRef = useRef<AbortController | null>(null);

  // --- Fetch ---
  const fetchData = async (overrideParams?: Record<string, string>) => {
    if (abortControllerRef.current) abortControllerRef.current.abort();
    const newController = new AbortController();
    abortControllerRef.current = newController;

    setIsLoading(true);
    try {
      const sourceFilters = overrideParams || filterValues;
      const currentSearchParams: Record<string, string> = {
        eventType__eventKind: "ALERT",
      };
      Object.entries(sourceFilters).forEach(([key, val]) => {
        if (val) currentSearchParams[key] = val;
      });

      const response: any = await getAlertIncidentsApi(
        moduleName,
        currentPage,
        rowsPerPage,
        currentSearchParams
      );

      if (newController.signal.aborted) return;

      if (response && response.results) {
        setDataList(response.results);
        setTotalItems(response.count);
      } else if (Array.isArray(response)) {
        setDataList(response);
        setTotalItems(response.length);
      } else {
        setDataList([]);
        setTotalItems(0);
      }
    } catch (error: any) {
      if (error.name !== "AbortError" && error.code !== "ERR_CANCELED") {
        toast.error("Failed to fetch alert incidents.");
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moduleName, currentPage, rowsPerPage]);

  // --- Handlers ---
  const handleFilterChange = (key: string, value: string) =>
    setFilterValues((prev) => ({ ...prev, [key]: value }));

  const handleSearch = () => {
    setCurrentPage(1);
    fetchData();
  };

  const handleClearFilters = () => {
    setFilterValues({});
    setCurrentPage(1);
    fetchData({});
  };

  const replaceRow = (updated: AlertIncidentData) => {
    setDataList((prev) =>
      prev.map((row) => (row.id === updated.id ? { ...row, ...updated } : row))
    );
  };

  const markIncidentSeen = (id?: number) => {
    if (!id) return;
    markAlertBellSeenApi([id])
      .then(() => window.dispatchEvent(new Event("alertBellRefresh")))
      .catch(() => {});
  };

  const handleView = (row: AlertIncidentData) => {
    setViewData(row);
    markIncidentSeen(row.id);
  };

  const handleAcknowledge = async (row: AlertIncidentData) => {
    if (!row.id || !canUpdate) return;
    setActionId(row.id);
    try {
      const updated = await acknowledgeAlertIncidentApi(row.id, moduleName);
      if (updated && updated.id) replaceRow(updated);
      else fetchData();
      markIncidentSeen(row.id);
      toast.success("Incident acknowledged.");
    } catch (error: any) {
      toast.error(extractApiError(error, "Failed to acknowledge incident."));
    } finally {
      setActionId(null);
    }
  };

  const handleResolve = async (row: AlertIncidentData) => {
    if (!row.id || !canUpdate) return;
    setActionId(row.id);
    try {
      const updated = await resolveAlertIncidentApi(row.id, moduleName);
      if (updated && updated.id) replaceRow(updated);
      else fetchData();
      markIncidentSeen(row.id);
      toast.success("Incident resolved.");
    } catch (error: any) {
      toast.error(extractApiError(error, "Failed to resolve incident."));
    } finally {
      setActionId(null);
    }
  };

  const tableHeaders = [
    "S.N.",
    "Severity",
    "Status",
    "Subject",
    "Title",
    "Occurrences",
    "First Seen",
    "Last Seen",
    "Actions",
  ];

  return (
    <div className="container mx-auto">
      {/* Header */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold text-text-primary dark:text-white mr-2">
          Alert Incidents
        </h1>
        <div className="flex items-center space-x-2 text-sm text-text-secondary">
          <Home size={16} className="text-gray-400" />
          <NavLink to="/dashboard" className="text-gray-400 hover:text-primary">
            Home
          </NavLink>
          <span>/</span>
          <span className="text-text-primary dark:text-white">Incidents</span>
        </div>
      </div>

      <FilterCard onSearch={handleSearch} onClear={handleClearFilters}>
        <Select
          label="Status"
          value={filterValues.status || ""}
          onChange={(val) => handleFilterChange("status", val)}
          options={INCIDENT_STATUS_OPTIONS}
          placeholder="Select Status"
        />
        <Select
          label="Severity"
          value={filterValues.severity || ""}
          onChange={(val) => handleFilterChange("severity", val)}
          options={SEVERITY_OPTIONS}
          placeholder="Select Severity"
        />
        <Input
          label="Title"
          value={filterValues.title__icontains || ""}
          onChange={(e) =>
            handleFilterChange("title__icontains", e.target.value)
          }
          placeholder="Search Title"
        />
      </FilterCard>

      <DataTable
        serverSide={true}
        data={dataList}
        totalItems={totalItems}
        currentPage={currentPage}
        rowsPerPage={rowsPerPage}
        onPageChange={setCurrentPage}
        onRowsPerPageChange={setRowsPerPage}
        headers={tableHeaders}
        isLoading={isLoading}
        renderRow={(row, index) => (
          <tr
            key={row.id || index}
            className="hover:bg-gray-50 dark:hover:bg-gray-700 border-b border-gray-200 dark:border-gray-700 transition-colors"
          >
            <td className="px-4 py-4 text-sm text-text-primary dark:text-white">
              {(currentPage - 1) * rowsPerPage + index + 1}
            </td>
            <td className="px-4 py-4 text-sm whitespace-nowrap">
              <StatusBadge status={row.severity} />
            </td>
            <td className="px-4 py-4 text-sm whitespace-nowrap">
              <StatusBadge status={row.status} />
            </td>
            <td className="px-4 py-4 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap">
              {row.subject ||
                row.client_name ||
                row.vendor_name ||
                row.company_name ||
                "-"}
            </td>
            <td className="px-4 py-4 text-sm text-text-primary dark:text-white max-w-[320px] truncate" title={row.title || ""}>
              {row.title || "-"}
            </td>
            <td className="px-4 py-4 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap">
              {row.occurrenceCount ?? 0}
            </td>
            <td className="px-4 py-4 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap">
              {formatDateTime(row.firstSeenAt)}
            </td>
            <td className="px-4 py-4 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap">
              {formatDateTime(row.lastSeenAt)}
            </td>
            <td className="px-4 py-4 text-sm">
              <div className="flex items-center space-x-2">
                <ViewButton onClick={() => handleView(row)} />
                {canUpdate && row.status === "OPEN" && (
                  <Button
                    variant="secondary"
                    size="xs"
                    title="Acknowledge"
                    disabled={actionId === row.id}
                    onClick={() => handleAcknowledge(row)}
                    leftIcon={<Check size={14} />}
                  >
                    Acknowledge
                  </Button>
                )}
                {canUpdate && row.status !== "RESOLVED" && (
                  <Button
                    variant="primary"
                    size="xs"
                    title="Resolve"
                    disabled={actionId === row.id}
                    onClick={() => handleResolve(row)}
                    leftIcon={<CheckCheck size={14} />}
                  >
                    Resolve
                  </Button>
                )}
              </div>
            </td>
          </tr>
        )}
      />

      {/* Read-only details */}
      <Modal
        isOpen={!!viewData}
        onClose={() => setViewData(null)}
        title="Incident Details"
        className="max-w-3xl"
      >
        {viewData && (
          <div className="space-y-4 max-h-[70vh] overflow-y-auto custom-scrollbar px-1">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div>
                <span className="block text-xs font-medium text-text-secondary dark:text-gray-400">
                  Severity
                </span>
                <StatusBadge status={viewData.severity} />
              </div>
              <div>
                <span className="block text-xs font-medium text-text-secondary dark:text-gray-400">
                  Status
                </span>
                <StatusBadge status={viewData.status} />
              </div>
              <div>
                <span className="block text-xs font-medium text-text-secondary dark:text-gray-400">
                  Subject
                </span>
                <span className="text-text-primary dark:text-white">
                  {viewData.subject || "-"}
                </span>
              </div>
              <div>
                <span className="block text-xs font-medium text-text-secondary dark:text-gray-400">
                  Source Key
                </span>
                <span className="font-mono text-text-primary dark:text-white break-all">
                  {viewData.sourceKey || "-"}
                </span>
              </div>
              <div>
                <span className="block text-xs font-medium text-text-secondary dark:text-gray-400">
                  Occurrences
                </span>
                <span className="text-text-primary dark:text-white">
                  {viewData.occurrenceCount ?? 0}
                </span>
              </div>
              <div>
                <span className="block text-xs font-medium text-text-secondary dark:text-gray-400">
                  Notification Cycle
                </span>
                <span className="text-text-primary dark:text-white">
                  {viewData.notificationCycle ?? 0}
                </span>
              </div>
              <div>
                <span className="block text-xs font-medium text-text-secondary dark:text-gray-400">
                  First Seen
                </span>
                <span className="text-text-primary dark:text-white">
                  {formatDateTime(viewData.firstSeenAt)}
                </span>
              </div>
              <div>
                <span className="block text-xs font-medium text-text-secondary dark:text-gray-400">
                  Last Seen
                </span>
                <span className="text-text-primary dark:text-white">
                  {formatDateTime(viewData.lastSeenAt)}
                </span>
              </div>
              <div>
                <span className="block text-xs font-medium text-text-secondary dark:text-gray-400">
                  Acknowledged At
                </span>
                <span className="text-text-primary dark:text-white">
                  {formatDateTime(viewData.acknowledgedAt)}
                </span>
              </div>
              <div>
                <span className="block text-xs font-medium text-text-secondary dark:text-gray-400">
                  Resolved At
                </span>
                <span className="text-text-primary dark:text-white">
                  {formatDateTime(viewData.resolvedAt)}
                </span>
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-text-secondary dark:text-gray-400 mb-1">
                Title
              </span>
              <p className="text-sm text-text-primary dark:text-white">
                {viewData.title || "-"}
              </p>
            </div>

            <div>
              <span className="block text-xs font-medium text-text-secondary dark:text-gray-400 mb-1">
                Message
              </span>
              <p className="text-sm text-text-secondary dark:text-gray-300 whitespace-pre-wrap">
                {viewData.message || "-"}
              </p>
            </div>

            <div>
              <span className="block text-xs font-medium text-text-secondary dark:text-gray-400 mb-1">
                Payload
              </span>
              <pre className="rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40 p-3 text-xs overflow-auto custom-scrollbar text-text-secondary dark:text-gray-300">
                {JSON.stringify(viewData.payload || {}, null, 2)}
              </pre>
            </div>

            <div className="flex justify-end pt-4 border-t border-gray-100 dark:border-gray-700">
              <Button variant="secondary" onClick={() => setViewData(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default AlertIncidents;
