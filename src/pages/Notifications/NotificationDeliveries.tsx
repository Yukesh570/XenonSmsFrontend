import React, { useState, useEffect, useRef } from "react";
import { Home, RefreshCw } from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";
import { toast } from "react-toastify";

// --- API ---
import {
  getNotificationDeliveriesApi,
  retryNotificationDeliveryApi,
  type NotificationDeliveryData,
} from "../../api/notificationDeliveryApi/notificationDeliveryApi";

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
  CHANNEL_OPTIONS,
  DELIVERY_STATUS_OPTIONS,
  DELIVERY_REASON_OPTIONS,
  extractApiError,
} from "./notificationConstants";

const NotificationDeliveries: React.FC = () => {
  const { canUpdate } = usePagePermissions();

  const [dataList, setDataList] = useState<NotificationDeliveryData[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [actionId, setActionId] = useState<number | null>(null);
  const [viewData, setViewData] = useState<NotificationDeliveryData | null>(
    null
  );

  const location = useLocation();
  const moduleName = location.pathname.split("/").pop() || "deliveries";
  const abortControllerRef = useRef<AbortController | null>(null);

  // --- Fetch ---
  const fetchData = async (overrideParams?: Record<string, string>) => {
    if (abortControllerRef.current) abortControllerRef.current.abort();
    const newController = new AbortController();
    abortControllerRef.current = newController;

    setIsLoading(true);
    try {
      const sourceFilters = overrideParams || filterValues;
      const currentSearchParams: Record<string, string> = {};
      Object.entries(sourceFilters).forEach(([key, val]) => {
        if (val) currentSearchParams[key] = val;
      });

      const response: any = await getNotificationDeliveriesApi(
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
        toast.error("Failed to fetch notification deliveries.");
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

  const handleRetry = async (row: NotificationDeliveryData) => {
    if (!row.id || !canUpdate) return;
    setActionId(row.id);
    try {
      const updated = await retryNotificationDeliveryApi(row.id, moduleName);
      if (updated && updated.id) {
        setDataList((prev) =>
          prev.map((item) =>
            item.id === updated.id ? { ...item, ...updated } : item
          )
        );
      } else {
        fetchData();
      }
      toast.success("Delivery queued for retry.");
    } catch (error: any) {
      toast.error(extractApiError(error, "Failed to retry delivery."));
    } finally {
      setActionId(null);
    }
  };

  const tableHeaders = [
    "S.N.",
    "Incident",
    "Recipient",
    "Channel",
    "Reason",
    "Status",
    "Attempts",
    "Queued At",
    "Error",
    "Actions",
  ];

  return (
    <div className="container mx-auto">
      {/* Header */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold text-text-primary dark:text-white mr-2">
          Notification Deliveries
        </h1>
        <div className="flex items-center space-x-2 text-sm text-text-secondary">
          <Home size={16} className="text-gray-400" />
          <NavLink to="/dashboard" className="text-gray-400 hover:text-primary">
            Home
          </NavLink>
          <span>/</span>
          <span className="text-text-primary dark:text-white">Deliveries</span>
        </div>
      </div>

      <FilterCard onSearch={handleSearch} onClear={handleClearFilters}>
        <Select
          label="Status"
          value={filterValues.status || ""}
          onChange={(val) => handleFilterChange("status", val)}
          options={DELIVERY_STATUS_OPTIONS}
          placeholder="Select Status"
        />
        <Select
          label="Channel"
          value={filterValues.channel || ""}
          onChange={(val) => handleFilterChange("channel", val)}
          options={CHANNEL_OPTIONS}
          placeholder="Select Channel"
        />
        <Select
          label="Delivery Reason"
          value={filterValues.deliveryReason || ""}
          onChange={(val) => handleFilterChange("deliveryReason", val)}
          options={DELIVERY_REASON_OPTIONS}
          placeholder="Select Reason"
        />
        <Input
          label="Recipient Key"
          value={filterValues.recipientKey__icontains || ""}
          onChange={(e) =>
            handleFilterChange("recipientKey__icontains", e.target.value)
          }
          placeholder="Search Recipient"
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
            <td
              className="px-4 py-4 text-sm text-text-primary dark:text-white max-w-[260px] truncate"
              title={row.incident_title || ""}
            >
              {row.incident_title ||
                (row.incident ? `#${row.incident}` : "-")}
            </td>
            <td
              className="px-4 py-4 text-sm text-text-secondary dark:text-gray-300 max-w-[220px] truncate"
              title={row.recipientKey || ""}
            >
              {row.recipientKey || "-"}
            </td>
            <td className="px-4 py-4 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap">
              {row.channel || "-"}
            </td>
            <td className="px-4 py-4 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap">
              {row.deliveryReason || "-"}
            </td>
            <td className="px-4 py-4 text-sm whitespace-nowrap">
              <StatusBadge status={row.status} />
            </td>
            <td className="px-4 py-4 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap">
              {row.attemptCount ?? 0}
            </td>
            <td className="px-4 py-4 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap">
              {formatDateTime(row.queuedAt)}
            </td>
            <td
              className="px-4 py-4 text-sm text-text-secondary dark:text-gray-300 max-w-[240px] truncate"
              title={row.errorMessage || ""}
            >
              {row.errorMessage || "-"}
            </td>
            <td className="px-4 py-4 text-sm">
              <div className="flex items-center space-x-2">
                <ViewButton onClick={() => setViewData(row)} />
                {canUpdate && row.status === "FAILED" && (
                  <Button
                    variant="primary"
                    size="xs"
                    title="Retry"
                    disabled={actionId === row.id}
                    onClick={() => handleRetry(row)}
                    leftIcon={<RefreshCw size={14} />}
                  >
                    Retry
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
        title="Delivery Details"
        className="max-w-3xl"
      >
        {viewData && (
          <div className="space-y-4 max-h-[70vh] overflow-y-auto custom-scrollbar px-1">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div>
                <span className="block text-xs font-medium text-text-secondary dark:text-gray-400">
                  Incident
                </span>
                <span className="text-text-primary dark:text-white">
                  {viewData.incident_title ||
                    (viewData.incident ? `#${viewData.incident}` : "-")}
                </span>
              </div>
              <div>
                <span className="block text-xs font-medium text-text-secondary dark:text-gray-400">
                  Status
                </span>
                <StatusBadge status={viewData.status} />
              </div>
              <div>
                <span className="block text-xs font-medium text-text-secondary dark:text-gray-400">
                  Recipient Key
                </span>
                <span className="font-mono text-text-primary dark:text-white break-all">
                  {viewData.recipientKey || "-"}
                </span>
              </div>
              <div>
                <span className="block text-xs font-medium text-text-secondary dark:text-gray-400">
                  Channel
                </span>
                <span className="text-text-primary dark:text-white">
                  {viewData.channel || "-"}
                </span>
              </div>
              <div>
                <span className="block text-xs font-medium text-text-secondary dark:text-gray-400">
                  Delivery Reason
                </span>
                <span className="text-text-primary dark:text-white">
                  {viewData.deliveryReason || "-"}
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
                  Attempts
                </span>
                <span className="text-text-primary dark:text-white">
                  {viewData.attemptCount ?? 0}
                </span>
              </div>
              <div>
                <span className="block text-xs font-medium text-text-secondary dark:text-gray-400">
                  Provider Message ID
                </span>
                <span className="font-mono text-text-primary dark:text-white break-all">
                  {viewData.providerMessageId || "-"}
                </span>
              </div>
              <div>
                <span className="block text-xs font-medium text-text-secondary dark:text-gray-400">
                  Queued At
                </span>
                <span className="text-text-primary dark:text-white">
                  {formatDateTime(viewData.queuedAt)}
                </span>
              </div>
              <div>
                <span className="block text-xs font-medium text-text-secondary dark:text-gray-400">
                  Sent At
                </span>
                <span className="text-text-primary dark:text-white">
                  {formatDateTime(viewData.sentAt)}
                </span>
              </div>
              <div>
                <span className="block text-xs font-medium text-text-secondary dark:text-gray-400">
                  Delivered At
                </span>
                <span className="text-text-primary dark:text-white">
                  {formatDateTime(viewData.deliveredAt)}
                </span>
              </div>
              <div>
                <span className="block text-xs font-medium text-text-secondary dark:text-gray-400">
                  Failed At
                </span>
                <span className="text-text-primary dark:text-white">
                  {formatDateTime(viewData.failedAt)}
                </span>
              </div>
              <div>
                <span className="block text-xs font-medium text-text-secondary dark:text-gray-400">
                  Next Retry At
                </span>
                <span className="text-text-primary dark:text-white">
                  {formatDateTime(viewData.nextRetryAt)}
                </span>
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-text-secondary dark:text-gray-400 mb-1">
                Error Message
              </span>
              <p className="text-sm text-text-secondary dark:text-gray-300 whitespace-pre-wrap break-words">
                {viewData.errorMessage || "-"}
              </p>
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

export default NotificationDeliveries;
