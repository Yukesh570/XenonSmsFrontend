import React, { useState, useEffect, useRef } from "react";
import { Home, Plus, Edit, Trash } from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";
import { toast } from "react-toastify";

// --- API ---
import {
  getClientContactsApi,
  deleteClientContactApi,
  type ClientContactData,
} from "../../api/clientContactApi/clientContactApi";
import { getClientsApi } from "../../api/clientApi/clientApi";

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
import ClientContactModal from "./ClientContactModal";
import {
  type Option,
  CONTACT_TYPE_OPTIONS,
  ACTIVE_OPTIONS,
} from "./notificationConstants";

const ClientContacts: React.FC = () => {
  const { canCreate, canUpdate, canDelete } = usePagePermissions();

  const [dataList, setDataList] = useState<ClientContactData[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingData, setEditingData] = useState<ClientContactData | null>(null);
  const [isViewMode, setIsViewMode] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [clientMap, setClientMap] = useState<Record<string, string>>({});
  const [clientOptions, setClientOptions] = useState<Option[]>([]);
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});

  const location = useLocation();
  const moduleName = location.pathname.split("/").pop() || "contacts";
  const abortControllerRef = useRef<AbortController | null>(null);

  // --- Load clients (for name resolution + filter) ---
  useEffect(() => {
    getClientsApi("client", 1, 1000)
      .then((res: any) => {
        const list = res?.results || (Array.isArray(res) ? res : []);
        const map: Record<string, string> = {};
        const options: Option[] = [];
        list.forEach((item: any) => {
          map[String(item.id)] = item.name || `Client ${item.id}`;
          options.push({
            label: item.name || `Client ${item.id}`,
            value: String(item.id),
          });
        });
        setClientMap(map);
        setClientOptions(options);
      })
      .catch(() => console.error("Failed to load clients"));
  }, []);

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

      const response: any = await getClientContactsApi(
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
        toast.error("Failed to fetch contacts.");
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

  const handleEdit = (item: ClientContactData) => {
    if (!canUpdate) return;
    setEditingData(item);
    setIsViewMode(false);
    setIsModalOpen(true);
  };

  const handleView = (item: ClientContactData) => {
    setEditingData(item);
    setIsViewMode(true);
    setIsModalOpen(true);
  };

  const handleDelete = async () => {
    if (!deleteId || !canDelete) return;
    setIsDeleting(true);
    try {
      await deleteClientContactApi(deleteId, moduleName);
      toast.success("Contact deleted successfully.");
      fetchData();
    } catch {
      toast.error("Failed to delete contact.");
    } finally {
      setIsDeleting(false);
      setDeleteId(null);
    }
  };

  const contactTypeLabel = (value?: string) =>
    CONTACT_TYPE_OPTIONS.find((opt) => opt.value === value)?.label ||
    value ||
    "-";

  const tableHeaders = [
    "S.N.",
    "Client",
    "Name",
    "Contact Type",
    "Email",
    "Phone",
    "Primary",
    "Active",
    "Actions",
  ];

  return (
    <div className="container mx-auto">
      {/* Header */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold text-text-primary dark:text-white mr-2">
          Client Contacts
        </h1>
        <div className="flex items-center space-x-2 text-sm text-text-secondary">
          <Home size={16} className="text-gray-400" />
          <NavLink to="/dashboard" className="text-gray-400 hover:text-primary">
            Home
          </NavLink>
          <span>/</span>
          <span className="text-text-primary dark:text-white">Contacts</span>
        </div>
      </div>

      <FilterCard onSearch={handleSearch} onClear={handleClearFilters}>
        <Select
          label="Client"
          value={filterValues.client || ""}
          onChange={(val) => handleFilterChange("client", val)}
          options={clientOptions}
          placeholder="Select Client"
        />
        <Select
          label="Contact Type"
          value={filterValues.contactType || ""}
          onChange={(val) => handleFilterChange("contactType", val)}
          options={CONTACT_TYPE_OPTIONS}
          placeholder="Select Contact Type"
        />
        <Select
          label="Status"
          value={filterValues.isActive || ""}
          onChange={(val) => handleFilterChange("isActive", val)}
          options={ACTIVE_OPTIONS}
          placeholder="Select Status"
        />
        <Input
          label="Email"
          value={filterValues.email__icontains || ""}
          onChange={(e) =>
            handleFilterChange("email__icontains", e.target.value)
          }
          placeholder="Search Email"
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
              Add Contact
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
              {row.client_name ||
                (row.client ? clientMap[String(row.client)] : "") ||
                (row.client ? `#${row.client}` : "-")}
            </td>
            <td className="px-4 py-4 text-sm text-text-primary dark:text-white whitespace-nowrap">
              {row.name || "-"}
            </td>
            <td className="px-4 py-4 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap">
              {contactTypeLabel(row.contactType)}
            </td>
            <td className="px-4 py-4 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap">
              {row.email || "-"}
            </td>
            <td className="px-4 py-4 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap">
              {row.phone || "-"}
            </td>
            <td className="px-4 py-4 text-sm whitespace-nowrap">
              <StatusBadge
                status={row.isPrimary ? "ACTIVE" : "DRAFT"}
                customText={row.isPrimary ? "Yes" : "No"}
              />
            </td>
            <td className="px-4 py-4 text-sm whitespace-nowrap">
              <StatusBadge
                status={row.isActive ? "ACTIVE" : "SUSPENDED"}
                customText={row.isActive ? "Active" : "Inactive"}
              />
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

      <ClientContactModal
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
        title="Delete Contact"
        message="Are you sure you want to delete this contact? This action cannot be undone."
      />
    </div>
  );
};

export default ClientContacts;
