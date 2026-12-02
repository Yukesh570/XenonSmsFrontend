import { useContext, useEffect, useMemo, useState, Fragment } from "react";
import { NavLink } from "react-router-dom";
import {
  getNavByUserType,
  type navUserData,
  updateNavUserRelationBulk,
} from "../../api/navUserRelationApi/navUserRelationApi";
import Button from "../../components/ui/Button";
import Input from "../../components/ui/Input";
import Select from "../../components/ui/Select";
import { toast } from "react-toastify";
import ToggleSwitch from "../../components/ui/ToggleSwitch";
import LoadingSpinner from "../../components/ui/LoadingSpinner";
import { NavItemsContext } from "../../context/navItemsContext";
import {
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Home,
  Lock,
  RotateCcw,
  Save,
} from "lucide-react";
import {
  isAdminUser,
  isRoleNavItem,
  usePagePermissions,
} from "../../hooks/usePagePermissions";
import { useAuth } from "../../context/AuthContext";
const userTypeOptions = [
  { value: "ADMIN", label: "ADMIN" },
  { value: "SALES", label: "SALES" },
  { value: "SUPPORT", label: "SUPPORT" },
  { value: "NOC", label: "NOC" },
  { value: "RATE", label: "RATE" },
  { value: "FINANCE", label: "FINANCE" },
  { value: "ACCOUNT_MANAGER", label: "Account Manager" },

];

type PermissionKeys = "read" | "write" | "delete" | "put";

const flattenItems = (items: navUserData[]): navUserData[] =>
  items.flatMap((item) =>
    item.children ? [item, ...flattenItems(item.children)] : [item]
  );

const PermissionsTable = () => {
  const { canUpdate } = usePagePermissions();
  const { payload } = useAuth();
  const isAdmin = isAdminUser(payload?.userType);
  const canEditPermissions = isAdmin || canUpdate;
  const [permissions, setPermissions] = useState<navUserData[]>([]);
  const [originalPermissions, setOriginalPermissions] = useState<navUserData[]>(
    []
  );
  const [selectedUserType, setSelectedUserType] = useState("ADMIN");
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [expandedRows, setExpandedRows] = useState<number[]>([]);
  const { refreshNavItems } = useContext(NavItemsContext);

  const changedIds = useMemo(() => {
    const flatPermissions = flattenItems(permissions);
    const flatOriginal = flattenItems(originalPermissions);
    const ids = new Set<number>();

    flatPermissions.forEach((currentItem) => {
      const originalItem = flatOriginal.find((i) => i.id === currentItem.id);
      if (!originalItem || !currentItem.permission || !originalItem.permission) {
        return;
      }
      if (
        currentItem.permission.read !== originalItem.permission.read ||
        currentItem.permission.write !== originalItem.permission.write ||
        currentItem.permission.delete !== originalItem.permission.delete ||
        currentItem.permission.put !== originalItem.permission.put
      ) {
        if (currentItem.permission.NavRelationid !== undefined) {
          ids.add(currentItem.permission.NavRelationid);
        }
      }
    });

    return ids;
  }, [permissions, originalPermissions]);

  const expandableIds = useMemo(() => {
    const ids: number[] = [];
    const collect = (items: navUserData[]) => {
      items.forEach((item) => {
        if (item.children && item.children.length > 0 && item.permission?.NavRelationid) {
          ids.push(item.permission.NavRelationid);
          collect(item.children);
        }
      });
    };
    collect(permissions);
    return ids;
  }, [permissions]);

  const isAllExpanded =
    expandableIds.length > 0 && expandableIds.every((id) => expandedRows.includes(id));

  const handleToggleExpandAll = () => {
    if (isAllExpanded) {
      setExpandedRows([]);
    } else {
      setExpandedRows(expandableIds);
    }
  };

  const handleResetChanges = () => {
    setPermissions(originalPermissions);
  };

  const filteredPermissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return permissions;

    const filterTree = (items: navUserData[]): navUserData[] => {
      return items.reduce<navUserData[]>((acc, item) => {
        const labelMatches = (item.label || "").toLowerCase().includes(q);
        const filteredChildren = item.children ? filterTree(item.children) : undefined;
        const hasMatchingChildren = Boolean(filteredChildren && filteredChildren.length > 0);

        if (labelMatches) {
          acc.push(item);
        } else if (hasMatchingChildren) {
          acc.push({ ...item, children: filteredChildren });
        }
        return acc;
      }, []);
    };

    return filterTree(permissions);
  }, [permissions, searchQuery]);

  const handleToggle = (id: number, key: PermissionKeys) => {
    const updatePermissions = (items: navUserData[]): navUserData[] => {
      return items.map((item) => {
        if (item.permission?.NavRelationid === id) {
          return {
            ...item,
            permission: {
              ...item.permission,
              [key]: !item.permission[key],
            },
          };
        }
        if (item.children) {
          return {
            ...item,
            children: updatePermissions(item.children),
          };
        }
        return item;
      });
    };
    setPermissions((prev) => updatePermissions(prev));
  };

  const toggleExpand = (id: number) => {
    setExpandedRows((prev) =>
      prev.includes(id) ? prev.filter((r) => r !== id) : [...prev, id]
    );
  };

  useEffect(() => {
    const fetctSideBar = async () => {
      setIsLoading(true);
      try {
        const data = await getNavByUserType({ userType: selectedUserType });
        setPermissions(data);
        setOriginalPermissions(data);
      } catch {
        toast.error(`Failed to load permissions for ${selectedUserType}.`);
        setPermissions([]);
        setOriginalPermissions([]);
      } finally {
        setIsLoading(false);
      }
    };
    fetctSideBar();
  }, [selectedUserType]);

  const handleSave = async () => {
    if (!canEditPermissions) {
      toast.error("Action locked: No permission to update permissions.");
      return;
    }
    setIsSaving(true);
    try {
      const flatPermissions = flattenItems(permissions);
      const changedPermissions = flatPermissions.filter(
        (currentItem) =>
          currentItem.permission?.NavRelationid !== undefined &&
          changedIds.has(currentItem.permission.NavRelationid)
      );

      if (changedPermissions.length === 0) {
        toast.info("No changes to save.");
        setIsSaving(false);
        return;
      }
      const dataToSave = changedPermissions.map((item) => ({
        id: item.permission!.NavRelationid,
        read: item.permission!.read,
        write: item.permission!.write,
        delete: item.permission!.delete,
        put: item.permission!.put,
      }));

      await updateNavUserRelationBulk(dataToSave);
      toast.success(`Permissions for ${selectedUserType} saved successfully!`);
      setOriginalPermissions(permissions);
      await refreshNavItems();
    } catch {
      toast.error(`Failed to save permissions for ${selectedUserType}.`);
    } finally {
      setIsSaving(false);
    }
  };
const renderRows = (items: navUserData[], level = 0) => {
    const isSearching = searchQuery.trim().length > 0;
    return items.map((item) => {
      if (!item.permission) {
        return null;
      }

      const hasChildren = Boolean(item.children && item.children.length > 0);
      const navRelId = item.permission.NavRelationid;
      const isExpanded =
        isSearching || (navRelId !== undefined && expandedRows.includes(navRelId));
      const isModified = navRelId !== undefined && changedIds.has(navRelId);
      const isAdminProtectedRoleRow =
        selectedUserType === "ADMIN" && isRoleNavItem(item);

      return (
        <Fragment key={navRelId}>
          <tr
            className={`transition-colors border-b border-gray-200 dark:border-gray-700 ${
              isModified
                ? "bg-primary/[0.04] dark:bg-primary/[0.08] hover:bg-primary/[0.07] dark:hover:bg-primary/[0.12]"
                : level === 0
                  ? "bg-gray-50/50 dark:bg-gray-800/60 hover:bg-gray-100/70 dark:hover:bg-gray-700/50"
                  : hasChildren
                    ? "bg-gray-50/25 dark:bg-gray-800/30 hover:bg-gray-100/50 dark:hover:bg-gray-700/40"
                    : "hover:bg-gray-50 dark:hover:bg-gray-700/50"
            }`}
          >
            <td
              className="px-4 py-2.5 text-sm text-text-primary dark:text-white"
              style={{ paddingLeft: `${level * 22 + 16}px` }}
            >
              <div className="flex items-center gap-2">
                {hasChildren ? (
                  <button
                    type="button"
                    onClick={() => navRelId !== undefined && toggleExpand(navRelId)}
                    className="w-5 h-5 flex items-center justify-center rounded hover:bg-gray-200/70 dark:hover:bg-gray-700 text-gray-500 hover:text-primary transition-colors focus:outline-none shrink-0"
                    aria-label={isExpanded ? "Collapse module" : "Expand module"}
                  >
                    {isExpanded ? (
                      <ChevronDown size={15} />
                    ) : (
                      <ChevronRight size={15} />
                    )}
                  </button>
                ) : level > 0 ? (
                  <span className="w-5 h-5 flex items-center justify-center shrink-0">
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        level >= 2
                          ? "border border-gray-400 dark:border-gray-500"
                          : "bg-gray-400 dark:bg-gray-500"
                      }`}
                    />
                  </span>
                ) : (
                  <span className="w-5 h-5 shrink-0" aria-hidden="true" />
                )}

                <span
                  onClick={() =>
                    hasChildren && navRelId !== undefined && toggleExpand(navRelId)
                  }
                  className={`${
                    level === 0
                      ? "font-semibold text-text-primary dark:text-white"
                      : hasChildren
                        ? "font-medium text-text-primary dark:text-gray-200"
                        : "font-normal text-text-secondary dark:text-gray-300"
                  } ${hasChildren ? "cursor-pointer select-none" : ""}`}
                >
                  {item.label || "No label"}
                </span>

                {hasChildren && (
                  <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-text-secondary dark:text-gray-300">
                    {item.children!.length}
                  </span>
                )}

                {isModified && (
                  <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-primary/10 text-primary">
                    Modified
                  </span>
                )}
              </div>
            </td>

            {isAdminProtectedRoleRow ? (
              <td colSpan={4} className="px-4 py-2.5 text-center">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full bg-gray-100 dark:bg-gray-700/70 text-text-secondary dark:text-gray-300 select-none">
                  <Lock size={12} />
                  Protected for ADMIN
                </span>
              </td>
            ) : (
              (["read", "write", "delete", "put"] as PermissionKeys[]).map(
                (key) => {
                  if (hasChildren && key !== "read") {
                    return (
                      <td key={key} className="px-4 py-2.5 text-center">
                        <span className="text-gray-300 dark:text-gray-600 select-none">
                          -
                        </span>
                      </td>
                    );
                  }

                  return (
                    <td key={key} className="px-4 py-2.5 text-center">
                      <div className="flex justify-center">
                        <ToggleSwitch
                          checked={item.permission![key]}
                          disabled={!canEditPermissions}
                          onChange={() =>
                            handleToggle(item.permission!.NavRelationid!, key)
                          }
                        />
                      </div>
                    </td>
                  );
                }
              )
            )}
          </tr>

          {hasChildren && isExpanded && renderRows(item.children!, level + 1)}
        </Fragment>
      );
    });
  };

  return (
    <div className="container mx-auto pb-6">
      {/* Top Header & Breadcrumb */}
      <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-text-primary dark:text-white">
            User Permissions
          </h1>
          <p className="text-xs text-text-secondary dark:text-gray-400 mt-0.5">
            Manage role-based module access and CRUD permissions across the system.
          </p>
        </div>

        <div className="flex items-center space-x-2 text-sm text-text-secondary">
          <Home size={16} className="text-gray-400" />
          <NavLink to="/dashboard" className="text-gray-400 hover:text-primary">
            Home
          </NavLink>
          <span>/</span>
          <span className="text-text-primary dark:text-white font-medium">
            User Permissions
          </span>
        </div>
      </div>

      {/* Role Selector & Toolbar Card */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm p-4 sm:p-5 mb-4">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:items-end gap-3 flex-1">
            <div className="w-full sm:w-64">
              <Select
                label="User Role"
                value={selectedUserType}
                onChange={(val) => setSelectedUserType(val)}
                options={userTypeOptions}
                placeholder="Select User Type"
                clearable={false}
              />
            </div>

            <div className="w-full sm:w-72">
              <Input
                label="Search Module"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter modules or pages..."
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {changedIds.size > 0 && (
              <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-primary/10 text-primary border border-primary/20">
                {changedIds.size} unsaved {changedIds.size === 1 ? "change" : "changes"}
              </span>
            )}

            {expandableIds.length > 0 && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleToggleExpandAll}
                leftIcon={
                  isAllExpanded ? (
                    <ChevronsDownUp size={15} />
                  ) : (
                    <ChevronsUpDown size={15} />
                  )
                }
              >
                {isAllExpanded ? "Collapse All" : "Expand All"}
              </Button>
            )}

            {changedIds.size > 0 && canEditPermissions && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleResetChanges}
                disabled={isSaving}
                leftIcon={<RotateCcw size={14} />}
              >
                Reset
              </Button>
            )}

            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleSave}
              disabled={isSaving || isLoading || !canEditPermissions}
              leftIcon={<Save size={15} />}
            >
              {isSaving ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </div>
      </div>

      {/* Permissions Table Card */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
            <thead className="bg-gray-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700">
              <tr>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-text-secondary dark:text-gray-400 uppercase tracking-wider">
                  Module
                </th>
                {["Read", "Create (Write)", "Delete", "Update (Put)"].map(
                  (col) => (
                    <th
                      key={col}
                      className="px-4 py-2.5 text-center text-xs font-medium text-text-secondary dark:text-gray-400 uppercase tracking-wider whitespace-nowrap"
                    >
                      {col}
                    </th>
                  )
                )}
              </tr>
            </thead>

            <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
              {isLoading ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-6 py-12 text-center text-text-secondary dark:text-gray-400"
                  >
                    <LoadingSpinner text="Loading permissions..." className="py-0" />
                  </td>
                </tr>
              ) : filteredPermissions.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-6 py-8 text-center text-sm text-text-secondary dark:text-gray-400"
                  >
                    {searchQuery.trim()
                      ? `No modules matching "${searchQuery.trim()}".`
                      : "No permissions found for this role."}
                  </td>
                </tr>
              ) : (
                renderRows(filteredPermissions)
              )}
            </tbody>
          </table>
        </div>
      </div>

      {!isLoading && filteredPermissions.length > 0 && (
        <div className="mt-4 flex justify-end gap-2.5">
          {changedIds.size > 0 && canEditPermissions && (
            <Button
              type="button"
              variant="secondary"
              onClick={handleResetChanges}
              disabled={isSaving}
              leftIcon={<RotateCcw size={15} />}
            >
              Reset
            </Button>
          )}
          <Button
            type="button"
            variant="primary"
            onClick={handleSave}
            disabled={isSaving || isLoading || !canEditPermissions}
            leftIcon={<Save size={15} />}
            className="px-6"
          >
            {isSaving ? "Saving Changes..." : "Save Changes"}
          </Button>
        </div>
      )}
    </div>
  );
};

export default PermissionsTable;
