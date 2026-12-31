import React, { useState, useEffect, useRef } from "react";
import { Home, Plus, Edit, Trash } from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";
import { toast } from "react-toastify";

// --- API ---
import {
  getNotificationRulesApi,
  deleteNotificationRuleApi,
  type NotificationRuleData,
} from "../../api/notificationRuleApi/notificationRuleApi";
import {
  getNotificationEventTypesApi,
  type NotificationEventTypeData,
} from "../../api/notificationEventTypeApi/notificationEventTypeApi";

// --- Components ---
import Button from "../../components/ui/Button";
import Input from "../../components/ui/Input";
import Select from "../../components/ui/Select";
import DataTable from "../../components/ui/DataTable";
import FilterCard from "../../components/ui/FilterCard";
import ViewButton from "../../components/ui/ViewButton";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { DeleteModal } from "../../components/modals/DeleteModal";
import { usePagePermissions } from "../../hooks/usePagePermissions";
import NotificationRuleModal from "./NotificationRuleModal";
import {
  SEVERITY_OPTIONS,
  ENABLED_OPTIONS,
} from "./notificationConstants";

const NotificationRules: React.FC = () => {
  const { canCreate, canUpdate, canDelete } = usePagePermissions();

  const [dataList, setDataList] = useState<NotificationRuleData[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingData, setEditingData] = useState<NotificationRuleData | null>(
    null
  );
  const [isViewMode, setIsViewMode] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [eventTypeMap, setEventTypeMap] = useState<Record<string, string>>({});
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});

  const location = useLocation();
  const moduleName = location.pathname.split("/").pop() || "rules";
  const abortControllerRef = useRef<AbortController | null>(null);

  // --- Load event types once (to resolve codes for the table) ---
  useEffect(() => {
    getNotificationEventTypesApi(moduleName, 1, 1000)
      .then((res: any) => {
        const list: NotificationEventTypeData[] =
          res?.results || (Array.isArray(res) ? res : []);
        const map: Record<string, string> = {};
        list.forEach((item) => {
          if (item.id !== undefined && item.id !== null) {
            map[String(item.id)] = item.name || item.code || String(item.id);
          }
        });
        setEventTypeMap(map);
      })
      .catch(() => console.error("Failed to load notification event types"));
  }, [moduleName]);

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

      const response: any = await getNotificationRulesApi(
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
        toast.error("Failed to fetch notification rules.");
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

  const handleAdd = () => {
    if (!canCreate) return;
    setEditingData(null);
    setIsViewMode(false);
    setIsModalOpen(true);
  };

  const handleEdit = (item: NotificationRuleData) => {
    if (!canUpdate) return;
    setEditingData(item);
    setIsViewMode(false);
    setIsModalOpen(true);
  };

  const handleView = (item: NotificationRuleData) => {
    setEditingData(item);
    setIsViewMode(true);
    setIsModalOpen(true);
  };

  const handleDelete = async () => {
    if (!deleteId || !canDelete) return;
    setIsDeleting(true);
    try {
      await deleteNotificationRuleApi(deleteId, moduleName);
      toast.success("Notification rule deleted successfully.");
      fetchData();
    } catch {
      toast.error("Failed to delete notification rule.");
    } finally {
      setIsDeleting(false);
      setDeleteId(null);
    }
  };

  const renderThreshold = (row: NotificationRuleData) => {
    if (!row.operator && !row.thresholdValue) return "-";
    return `${row.operator || ""} ${row.thresholdValue ?? ""}`.trim();
  };

  const tableHeaders = [
    "S.N.",
    "Event Type",
    "Scope",
    "Severity",
    "Threshold",
    "Enabled",
    "Recipients",
    "Actions",
  ];

  return (
    <div className="container mx-auto">
      {/* Header */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold text-text-primary dark:text-white mr-2">
          Notification Rules
        </h1>
        <div className="flex items-center space-x-2 text-sm text-text-secondary">
          <Home size={16} className="text-gray-400" />
          <NavLink to="/dashboard" className="text-gray-400 hover:text-primary">
            Home
          </NavLink>
          <span>/</span>
          <span className="text-text-primary dark:text-white">
            Notification Rules
          </span>
        </div>
      </div>

      <FilterCard onSearch={handleSearch} onClear={handleClearFilters}>
        <Input
          label="Event Type"
          value={filterValues.eventType__code__icontains || ""}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
            handleFilterChange("eventType__code__icontains", e.target.value)
          }
          placeholder="Search Event Type"
        />
        <Select
          label="Severity"
          value={filterValues.severity || ""}
          onChange={(val) => handleFilterChange("severity", val)}
          options={SEVERITY_OPTIONS}
          placeholder="Select Severity"
        />
        <Select
          label="Status"
          value={filterValues.isEnabled || ""}
          onChange={(val) => handleFilterChange("isEnabled", val)}
          options={ENABLED_OPTIONS}
          placeholder="Select Status"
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
        headerActions={
          canCreate ? (
            <Button
              variant="primary"
              onClick={handleAdd}
              leftIcon={<Plus size={18} />}
            >
              Add Rule
            </Button>
          ) : undefined
        }
        renderRow={(row, index) => (
          <tr
            key={row.id || index}
            className="hover:bg-gray-50 dark:hover:bg-gray-700 border-b border-gray-200 dark:border-gray-700 transition-colors"
          >
            <td className="px-4 py-4 text-sm text-text-primary dark:text-white">
              {(currentPage - 1) * rowsPerPage + index + 1}
            </td>
            <td className="px-4 py-4 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap">
              <span className="font-medium text-primary">
                {row.eventTypeDetail?.name ||
                  row.eventTypeDetail?.code ||
                  (row.eventType ? eventTypeMap[String(row.eventType)] : "") ||
                  (row.eventType ? `#${row.eventType}` : "-")}
              </span>
            </td>
            <td className="px-4 py-4 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap">
              {row.scope || "-"}
            </td>
            <td className="px-4 py-4 text-sm whitespace-nowrap">
              <StatusBadge status={row.severity} />
            </td>
            <td className="px-4 py-4 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap">
              {renderThreshold(row)}
            </td>
            <td className="px-4 py-4 text-sm whitespace-nowrap">
              <StatusBadge
                status={row.isEnabled ? "ACTIVE" : "SUSPENDED"}
                customText={row.isEnabled ? "Enabled" : "Disabled"}
              />
            </td>
            <td className="px-4 py-4 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap">
              {row.recipients ? row.recipients.length : 0}
            </td>
            <td className="px-4 py-4 text-sm">
              <div className="flex items-center space-x-2">
                <ViewButton onClick={() => handleView(row)} />
                {canUpdate && (
                  <Button
                    variant="secondary"
                    size="xs"
                    onClick={() => handleEdit(row)}
                    title="Edit"
                  >
                    <Edit size={14} />
                  </Button>
                )}
                {canDelete && (
                  <Button
                    variant="danger"
                    size="xs"
                    onClick={() => setDeleteId(row.id!)}
                    title="Delete"
                  >
                    <Trash size={14} />
                  </Button>
                )}
              </div>
            </td>
          </tr>
        )}
      />

      <NotificationRuleModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={fetchData}
        moduleName={moduleName}
        editingData={editingData}
        isViewMode={isViewMode}
      />

      <DeleteModal
        isOpen={!!deleteId}
        onClose={() => setDeleteId(null)}
        onConfirm={handleDelete}
        isDeleting={isDeleting}
        title="Delete Notification Rule"
        message="Are you sure you want to delete this notification rule? This action cannot be undone."
      />
    </div>
  );
};

export default NotificationRules;
