import React, { useState, useEffect, useRef } from "react";
import { Home, Plus, Edit, Trash } from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";
import { toast } from "react-toastify";

import {
  getNotificationEventTypesApi,
  deleteNotificationEventTypeApi,
  type NotificationEventTypeData,
} from "../../api/notificationEventTypeApi/notificationEventTypeApi";

import Button from "../../components/ui/Button";
import Input from "../../components/ui/Input";
import Select from "../../components/ui/Select";
import DataTable from "../../components/ui/DataTable";
import FilterCard from "../../components/ui/FilterCard";
import ViewButton from "../../components/ui/ViewButton";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { DeleteModal } from "../../components/modals/DeleteModal";
import { usePagePermissions } from "../../hooks/usePagePermissions";
import NotificationEventTypeModal from "./NotificationEventTypeModal";
import {
  ACTIVE_OPTIONS,
  EVENT_CATEGORY_OPTIONS,
  EVENT_KIND_OPTIONS,
  SEVERITY_OPTIONS,
  extractApiError,
} from "./notificationConstants";

const NotificationEventTypes: React.FC = () => {
  const { canCreate, canUpdate, canDelete } = usePagePermissions();

  const [dataList, setDataList] = useState<NotificationEventTypeData[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [currentPage, setCurrentPage] = useState(1);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingData, setEditingData] = useState<NotificationEventTypeData | null>(null);
  const [isViewMode, setIsViewMode] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [filterValues, setFilterValues] = useState<Record<string, string>>({});

  const location = useLocation();
  const moduleName = location.pathname.split("/").pop() || "eventTypes";
  const abortControllerRef = useRef<AbortController | null>(null);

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

      const response: any = await getNotificationEventTypesApi(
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
        toast.error("Failed to fetch notification event types.");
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

  const handleEdit = (item: NotificationEventTypeData) => {
    if (!canUpdate) return;
    setEditingData(item);
    setIsViewMode(false);
    setIsModalOpen(true);
  };

  const handleView = (item: NotificationEventTypeData) => {
    setEditingData(item);
    setIsViewMode(true);
    setIsModalOpen(true);
  };

  const handleDelete = async () => {
    if (!deleteId || !canDelete) return;
    setIsDeleting(true);
    try {
      await deleteNotificationEventTypeApi(deleteId, moduleName);
      toast.success("Event type deleted successfully.");
      fetchData();
    } catch (error: any) {
      toast.error(extractApiError(error, "Failed to delete event type."));
    } finally {
      setIsDeleting(false);
      setDeleteId(null);
    }
  };

  const tableHeaders = [
    "S.N.",
    "Name",
    "Kind",
    "Category",
    "Severity",
    "Status",
    "Actions",
  ];

  return (
    <div className="container mx-auto">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold text-text-primary dark:text-white mr-2">
          Notification Event Types
        </h1>
        <div className="flex items-center space-x-2 text-sm text-text-secondary">
          <Home size={16} className="text-gray-400" />
          <NavLink to="/dashboard" className="text-gray-400 hover:text-primary">
            Home
          </NavLink>
          <span>/</span>
          <span className="text-text-primary dark:text-white">Event Types</span>
        </div>
      </div>

      <FilterCard onSearch={handleSearch} onClear={handleClearFilters}>
        <Input
          label="Name"
          value={filterValues.name__icontains || ""}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
            handleFilterChange("name__icontains", e.target.value)
          }
          placeholder="Search Name"
        />
        <Select
          label="Kind"
          value={filterValues.eventKind || ""}
          onChange={(val) => handleFilterChange("eventKind", val)}
          options={EVENT_KIND_OPTIONS}
          placeholder="Select Kind"
        />
        <Select
          label="Category"
          value={filterValues.category || ""}
          onChange={(val) => handleFilterChange("category", val)}
          options={EVENT_CATEGORY_OPTIONS}
          placeholder="Select Category"
        />
        <Select
          label="Severity"
          value={filterValues.defaultSeverity || ""}
          onChange={(val) => handleFilterChange("defaultSeverity", val)}
          options={SEVERITY_OPTIONS}
          placeholder="Select Severity"
        />
        <Select
          label="Status"
          value={filterValues.isActive || ""}
          onChange={(val) => handleFilterChange("isActive", val)}
          options={ACTIVE_OPTIONS}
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
          canCreate && (
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus size={16} />}
              onClick={handleAdd}
            >
              Add Event Type
            </Button>
          )
        }
        renderRow={(row, index) => (
          <tr
            key={row.id || index}
            className="hover:bg-gray-50 dark:hover:bg-gray-700 border-b border-gray-200 dark:border-gray-700"
          >
            <td className="px-4 py-4 text-sm text-text-primary dark:text-white">
              {(currentPage - 1) * rowsPerPage + index + 1}
            </td>
            <td
              className="px-4 py-4 text-sm font-medium text-primary cursor-pointer hover:underline whitespace-nowrap"
              onClick={() => handleView(row)}
            >
              {row.name}
            </td>
            <td className="px-4 py-4 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap">
              {row.eventKind || "-"}
            </td>
            <td className="px-4 py-4 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap">
              {row.category || "-"}
            </td>
            <td className="px-4 py-4 text-sm">
              <StatusBadge status={row.defaultSeverity} />
            </td>
            <td className="px-4 py-4 text-sm">
              <StatusBadge
                status={row.isActive ? "ACTIVE" : "INACTIVE"}
                customText={row.isActive ? "Active" : "Inactive"}
              />
            </td>
            <td className="px-4 py-3 text-sm font-medium whitespace-nowrap">
              <div className="flex items-center gap-2">
                <ViewButton onClick={() => handleView(row)} />
                {canUpdate && (
                  <button
                    type="button"
                    onClick={() => handleEdit(row)}
                    className="text-primary hover:text-primary-dark p-1 rounded"
                    title="Edit"
                  >
                    <Edit size={16} />
                  </button>
                )}
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => row.id && setDeleteId(row.id)}
                    className="p-2 bg-red-600 text-white rounded-md hover:bg-red-700"
                    title="Delete"
                  >
                    <Trash size={14} />
                  </button>
                )}
              </div>
            </td>
          </tr>
        )}
      />

      <NotificationEventTypeModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={() => fetchData()}
        moduleName={moduleName}
        editingData={editingData}
        isViewMode={isViewMode}
      />

      <DeleteModal
        isOpen={!!deleteId}
        onClose={() => setDeleteId(null)}
        onConfirm={handleDelete}
        title="Delete Event Type"
        message="Are you sure you want to delete this event type? If it is used by rules or incidents, deactivate it instead."
        isDeleting={isDeleting}
      />
    </div>
  );
};

export default NotificationEventTypes;
