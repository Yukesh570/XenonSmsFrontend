import React, { useState, useEffect, useCallback, useRef } from "react";
import Modal from "../../../ui/Modal";
import { DeleteModal } from "../../DeleteModal";
import {
  deleteCustomRouteApi,
  getCustomRoutesApi,
  getRouteGroupCountriesApi,
  createRouteGroupCountryApi,
  updateRouteGroupCountryApi,
  deleteRouteGroupCountryApi,
  createCustomRouteApi,
  bulkUpdateCustomRouteApi,
  type RouteGroupCountryData,
  type CustomRouteData,
} from "../../../../api/routeManagerApi/customRouteApi";
import { CustomRouteModal } from "./CustomRouteModal";
import { CustomRoutePercentModal } from "./CustomRoutePercentModal";
import { getVendorsApi } from "../../../../api/connectivityApi/vendorApi";
import { getCountriesApi } from "../../../../api/settingApi/countryApi/countryApi";
import { getOperatorNetworkCodelookupApi } from "../../../../api/operatorNetworkCodeApi/operatorNetworkCodeApi";
import { findVendorRateApi } from "../../../../api/rateApi/vendorRateApi";
import { findCustomerRateApi } from "../../../../api/rateApi/customerRateApi";
import { toast } from "react-toastify";
import Button from "../../../ui/Button";
import Select from "../../../ui/Select";
import Input from "../../../ui/Input";
import { StatusBadge } from "../../../ui/StatusBadge";
import { RatesHoverDropdown } from "../../../ui/RatesHoverDropdown";
import { CountryFlag } from "../../../ui/CountryFlag";
import ContextMenu, { type ContextMenuItem } from "../../../ui/ContextMenu";
import ToggleSwitch from "../../../ui/ToggleSwitch";
import LoadingSpinner from "../../../ui/LoadingSpinner";
import {
  Plus,
  Trash2,
  Trash,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Save,
  CheckCircle2,
  AlertCircle,
  Edit,
  Eye,
  X,
  Filter,
  Loader2,
  Search,
} from "lucide-react";

interface Option {
  label: string;
  value: string;
  displayLabel?: string;
  icon?: React.ReactNode;
}

interface NewRow {
  _id: string;
  MCC: string;
  MNC: string;
  terminatingVendor: string;
  priority: string;
  trafficPercentage: string;
  trafficVolume: string;
  status: string;
  vendorRate?: string;
  vendorCurrencyCode?: string;
  vendorRateBase?: string;
  customerRate?: string;
  customerCurrencyCode?: string;
  customerRateBase?: string;
  allVendorRates?: any[];
  allCustomerRates?: any[];
  baseCurrencyCode?: string;
  network?: string;
}

interface Section {
  config: RouteGroupCountryData;
  routes: CustomRouteData[];
  loading: boolean;
  newRows: NewRow[];
  isOpen: boolean;
  saving: boolean;
  searchExpanded: boolean;
}

interface SubRouteTableModalProps {
  isOpen: boolean;
  onClose: () => void;
  routeGroup: string | null;
  routeGroupId?: number | null;
  initialCountryName?: string | null;
  moduleName: string;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

const FilterInput = ({
  fieldKey,
  placeholder,
  value,
  onChange,
  type = "text",
}: {
  fieldKey: string;
  placeholder: string;
  value: string;
  onChange: (key: string, val: string) => void;
  type?: string;
}) => (
  <div className="w-full inline-filter-wrapper relative">
    <Input
      type={type}
      label=""
      name={fieldKey}
      value={value || ""}
      onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange(fieldKey, e.target.value)}
      placeholder={placeholder}
    />
  </div>
);

const routingTypeOptions = [
  { label: "Priority", value: "PRIORITY" },
  { label: "Percentage", value: "PERCENTAGE" },
  { label: "Volume", value: "VOLUME" },
];
const statusOptions = [
  { label: "Active", value: "ACTIVE" },
  { label: "Inactive", value: "INACTIVE" },
];

const configFilterOptions = [
  { label: "All Types", value: "ALL" },
  { label: "Priority", value: "PRIORITY" },
  { label: "Percentage", value: "PERCENTAGE" },
  { label: "Volume", value: "VOLUME" },
];

const emptyRow = (): NewRow => ({
  _id: String(Date.now() + Math.random()),
  MCC: "",
  MNC: "",
  terminatingVendor: "",
  priority: "1",
  trafficPercentage: "",
  trafficVolume: "",
  status: "ACTIVE",
});

const normalizeKey = (mcc: any, mnc: any): string => {
  let normMcc = "";
  if (mcc !== null && mcc !== undefined && !isNaN(Number(mcc)) && String(mcc).trim() !== "") {
    normMcc = String(Number(mcc));
  } else {
    normMcc = String(mcc || "");
  }

  let normMnc = "";
  if (mnc !== null && mnc !== undefined && !isNaN(Number(mnc)) && String(mnc).trim() !== "") {
    normMnc = String(Number(mnc));
  } else {
    normMnc = String(mnc || "");
  }

  return `${normMcc}-${normMnc}`;
};

const formatGroupKeyLabel = (groupKey: string): string => {
  const [mcc, mnc] = groupKey.split("-");
  if (!mcc || mcc.trim() === "") return "Unassigned Network Group";
  if (!mnc || mnc.trim() === "") return `MCC ${mcc} / MNC (Select MNC)`;
  return `MCC ${mcc} / MNC ${mnc}`;
};

export const getMncMarginInfo = (
  itemData: any,
  selectedMnc?: string | null
): { margin?: number; marginPercentage?: number } | null => {
  if (!selectedMnc) return null;
  const mncStr = selectedMnc.trim();

  // 1. Check allMargins dictionary
  if (itemData.allMargins && itemData.allMargins[mncStr]) {
    const m = itemData.allMargins[mncStr];
    return {
      margin: m.margin !== undefined && m.margin !== null ? Number(m.margin) : undefined,
      marginPercentage: m.marginPercentage !== undefined && m.marginPercentage !== null ? Number(m.marginPercentage) : undefined,
    };
  }

  // 2. Check in allCustomerRates
  if (Array.isArray(itemData.allCustomerRates)) {
    const cust = itemData.allCustomerRates.find(
      (r: any) => String(r.MNC ?? r.mnc ?? "").trim() === mncStr
    );
    if (cust && cust.margin !== undefined && cust.margin !== null) {
      return {
        margin: Number(cust.margin),
        marginPercentage: cust.marginPercentage !== undefined && cust.marginPercentage !== null ? Number(cust.marginPercentage) : undefined,
      };
    }
  }

  // 3. Check in allVendorRates
  if (Array.isArray(itemData.allVendorRates)) {
    const vend = itemData.allVendorRates.find(
      (r: any) => String(r.MNC ?? r.mnc ?? "").trim() === mncStr
    );
    if (vend && vend.margin !== undefined && vend.margin !== null) {
      return {
        margin: Number(vend.margin),
        marginPercentage: vend.marginPercentage !== undefined && vend.marginPercentage !== null ? Number(vend.marginPercentage) : undefined,
      };
    }
  }

  // 4. Compute from rateBase if available
  const custItem = Array.isArray(itemData.allCustomerRates)
    ? itemData.allCustomerRates.find((r: any) => String(r.MNC ?? r.mnc ?? "").trim() === mncStr) ||
      itemData.allCustomerRates.find((r: any) => String(r.MNC ?? r.mnc ?? "").trim() === "ALL")
    : null;
  const vendItem = Array.isArray(itemData.allVendorRates)
    ? itemData.allVendorRates.find((r: any) => String(r.MNC ?? r.mnc ?? "").trim() === mncStr) ||
      itemData.allVendorRates.find((r: any) => String(r.MNC ?? r.mnc ?? "").trim() === "ALL")
    : null;

  const crBase = custItem?.rateBase !== undefined && custItem?.rateBase !== null
    ? Number(custItem.rateBase)
    : itemData.customerRateBase != null && !["N/A", "Error"].includes(String(itemData.customerRateBase))
    ? Number(itemData.customerRateBase)
    : null;

  const vrBase = vendItem?.rateBase !== undefined && vendItem?.rateBase !== null
    ? Number(vendItem.rateBase)
    : itemData.vendorRateBase != null && !["N/A", "Error"].includes(String(itemData.vendorRateBase))
    ? Number(itemData.vendorRateBase)
    : null;

  if (crBase != null && vrBase != null && !isNaN(crBase) && !isNaN(vrBase)) {
    const margin = crBase - vrBase;
    const marginPercentage = crBase !== 0 ? (margin / crBase) * 100 : 0;
    return { margin, marginPercentage };
  }

  return null;
};

export const SubRouteTableModal: React.FC<SubRouteTableModalProps> = ({
  isOpen,
  onClose,
  routeGroup,
  routeGroupId,
  initialCountryName,
  moduleName,
  canCreate,
  canUpdate,
  canDelete,
}) => {
  const [vendorOptions, setVendorOptions] = useState<{ label: string; value: string }[]>([]);
  const [countryOptions, setCountryOptions] = useState<any[]>([]);
  const [countryIsoMap, setCountryIsoMap] = useState<Record<string, string>>({});

  const [networkCodesByCountry, setNetworkCodesByCountry] = useState<
    Record<
      string,
      {
        mccOptions: { label: string; value: string }[];
        mncOptions: Option[];
        brandMap: Record<string, string>;
      }
    >
  >({});

  const [configSectionOpen, setConfigSectionOpen] = useState(false);
  const [configFilter, setConfigFilter] = useState("ALL");
  const [newCountry, setNewCountry] = useState("");
  const [newRoutingType, setNewRoutingType] = useState("PRIORITY");
  const [newConfigStatus, setNewConfigStatus] = useState("ACTIVE");
  const [newLowCostPolicy, setNewLowCostPolicy] = useState(false);
  const [newLowCostPolicyLimit, setNewLowCostPolicyLimit] = useState("");
  const [isAddingConfig, setIsAddingConfig] = useState(false);

  const [countrySearchTerm, setCountrySearchTerm] = useState("");

  const [deleteConfigData, setDeleteConfigData] = useState<{ id: number; countryName: string } | null>(null);
  const [sections, setSections] = useState<Section[]>([]);
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [isLoadingConfigs, setIsLoadingConfigs] = useState(false);

  const toggleGroupCollapse = (countryId: string, groupKey: string) => {
    const fullKey = `${countryId}-${groupKey}`;
    setCollapsedGroups(prev => {
      const newSet = new Set(prev);
      if (newSet.has(fullKey)) {
        newSet.delete(fullKey);
      } else {
        newSet.add(fullKey);
      }
      return newSet;
    });
  };
  const hasFetchedRef = useRef(false);
  const isOverallLoading = isLoadingConfigs || (isOpen && !hasFetchedRef.current);
  const [deleteRouteData, setDeleteRouteData] = useState<{ id: number; name: string; countryId: string } | null>(null);

  const [sectionErrors, setSectionErrors] = useState<Record<string, string>>({});
  const [sectionFilters, setSectionFilters] = useState<Record<string, Record<string, string>>>({});

  const [contextMenuPos, setContextMenuPos] = useState<{ x: number; y: number } | null>(null);
  const [selectedRoute, setSelectedRoute] = useState<CustomRouteData | null>(null);
  const [selectedRouteCountryId, setSelectedRouteCountryId] = useState<string>("");
  const [selectedRoutingType, setSelectedRoutingType] = useState<"PRIORITY" | "PERCENTAGE" | "VOLUME">("PRIORITY");

  const [isEditPriorityModalOpen, setIsEditPriorityModalOpen] = useState(false);
  const [isEditPercentModalOpen, setIsEditPercentModalOpen] = useState(false);
  const [editingRouteData, setEditingRouteData] = useState<CustomRouteData | null>(null);
  const [isRouteViewMode, setIsRouteViewMode] = useState(false);
  const [selectedMncByRoute, setSelectedMncByRoute] = useState<Record<string | number, string>>({});

  const handleRouteContextMenu = (
    e: React.MouseEvent,
    route: CustomRouteData,
    countryId: string,
    routingType: "PRIORITY" | "PERCENTAGE" | "VOLUME"
  ) => {
    e.preventDefault();
    setContextMenuPos({ x: e.clientX, y: e.clientY });
    setSelectedRoute(route);
    setSelectedRouteCountryId(countryId);
    setSelectedRoutingType(routingType);
  };

  const routeMenuItems: ContextMenuItem[] = selectedRoute
    ? [
      {
        label: "View Route",
        icon: <Eye size={16} />,
        onClick: () => {
          setEditingRouteData(selectedRoute);
          setIsRouteViewMode(true);
          if (selectedRoutingType === "PERCENTAGE") {
            setIsEditPercentModalOpen(true);
          } else {
            setIsEditPriorityModalOpen(true);
          }
        },
      },
      ...(canUpdate
        ? [
          {
            label: "Edit Route",
            icon: <Edit size={16} />,
            onClick: () => {
              setEditingRouteData(selectedRoute);
              setIsRouteViewMode(false);
              if (selectedRoutingType === "PERCENTAGE") {
                setIsEditPercentModalOpen(true);
              } else {
                setIsEditPriorityModalOpen(true);
              }
            },
          },
        ]
        : []),
      ...(canDelete
        ? [
          {
            label: "Delete Route",
            icon: <Trash size={16} />,
            variant: "danger" as const,
            onClick: () => {
              const vendorMatch = vendorOptions.find(v => String(v.value) === String(selectedRoute.terminatingVendor));
              const displayName = selectedRoute.name || (selectedRoute as any).terminatingVendorProfileName || vendorMatch?.label || `Route #${selectedRoute.id}`;
              setDeleteRouteData({
                id: selectedRoute.id!,
                name: displayName,
                countryId: selectedRouteCountryId,
              });
            },
          },
        ]
        : []),
    ]
    : [];

  const handleFilterChange = (countryId: string, fieldKey: string, val: string) => {
    setSectionFilters((prev) => ({
      ...prev,
      [countryId]: {
        ...(prev[countryId] || {}),
        [fieldKey]: val,
      },
    }));
  };

  const toggleSearchExpand = (countryId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSections(prev => prev.map(s => {
      if (String(s.config.country) === countryId) {
        return { ...s, searchExpanded: !s.searchExpanded };
      }
      return s;
    }));
  };

  const fetchNetworkCodesForCountry = useCallback(
    async (countryId: string, countryName: string) => {
      if (!countryId || !countryName) return;

      try {
        const res = await getOperatorNetworkCodelookupApi(1, 1000, {
          country__name: countryName,
        });
        const list = res.results || (Array.isArray(res) ? res : []);

        const uniqueMccs = Array.from(new Set(list.map((item: any) => item.MCC))).filter(Boolean);

        const mncMap = new Map<string, string>();
        const brandMap: Record<string, string> = {};

        list.forEach((item: any) => {
          if (item.MNC) {
            const rawMnc = String(item.MNC);
            const mncStr = rawMnc.includes("(") ? rawMnc.split("(")[0].trim() : rawMnc.trim();
            const opName = String(item.operator || item.operatorName || item.brandName || "").trim();

            if (opName && opName !== mncStr && opName !== String(Number(mncStr))) {
              brandMap[mncStr] = opName;
              if (!mncMap.has(mncStr)) {
                mncMap.set(mncStr, mncStr);
              }
            } else {
              if (!mncMap.has(mncStr)) {
                mncMap.set(mncStr, mncStr);
              }
            }
          }
        });

        const mncOptionsFormatted = Array.from(mncMap.entries()).map(([value, label]) => ({
          label,
          value,
        }));

        setNetworkCodesByCountry((prev) => ({
          ...prev,
          [countryId]: {
            mccOptions: uniqueMccs.map((mcc) => ({ label: String(mcc), value: String(mcc) })),
            mncOptions: mncOptionsFormatted,
            brandMap,
          },
        }));
      } catch (err) {
        console.error("Failed to fetch MCC/MNC options:", err);
      }
    },
    [],
  );

  const fetchConfigs = useCallback(
    async (options?: { openCountryId?: string; silent?: boolean }) => {
      if (!routeGroupId) return;
      if (!options?.silent) {
        setIsLoadingConfigs(true);
      }
      try {
        const res = await getRouteGroupCountriesApi(moduleName, 1, 1000, {
          routeGroup: routeGroupId,
        });
        const results: RouteGroupCountryData[] = res.results || [];

        const routesPromises = results.map((cfg) => {
          if (!routeGroupId && !routeGroup) {
            return Promise.resolve({ countryId: String(cfg.country), routes: [] });
          }

          const params = routeGroupId
            ? { routeGroup: routeGroupId, country: String(cfg.country) }
            : { routeGroup__name: routeGroup, country: String(cfg.country) };

          return getCustomRoutesApi(moduleName, 1, 200, params)
            .then((r) => ({ countryId: String(cfg.country), routes: r.results || [] }))
            .catch(() => ({ countryId: String(cfg.country), routes: [] }));
        });

        const allCountryRoutes = await Promise.all(routesPromises);
        const routesByCountryMap = new Map(
          allCountryRoutes.map((item) => [item.countryId, item.routes])
        );

        setSections((prev) => {
          const prevMap = new Map(prev.map((s) => [String(s.config.country), s]));
          return results.map((cfg) => {
            const countryKey = String(cfg.country);
            const existing = prevMap.get(countryKey);
            const loadedRoutes = routesByCountryMap.get(countryKey) || [];

            let openState = false;
            if (options?.openCountryId) {
              openState = countryKey === options.openCountryId ? true : (existing ? existing.isOpen : false);
            } else {
              // Auto-open if matching target country or if only 1 country exists
              const shouldAutoOpen = initialCountryName
                ? (cfg.countryName && cfg.countryName.toLowerCase().trim() === initialCountryName.toLowerCase().trim()) ||
                countryKey === initialCountryName
                : results.length === 1;
              openState = existing ? existing.isOpen : shouldAutoOpen;
            }

            if (openState && cfg.countryName) {
              fetchNetworkCodesForCountry(countryKey, cfg.countryName);
            }

            return existing
              ? {
                ...existing,
                config: cfg,
                isOpen: openState,
                routes: existing.routes.length > 0 ? existing.routes : loadedRoutes,
              }
              : {
                config: cfg,
                routes: loadedRoutes,
                loading: false,
                newRows: [],
                isOpen: openState,
                saving: false,
                searchExpanded: false,
              };
          });
        });

        if (options?.openCountryId) {
          const targetId = options.openCountryId;
          setTimeout(() => {
            const el = document.getElementById(`country-section-${targetId}`);
            if (el) {
              el.scrollIntoView({ behavior: "smooth", block: "nearest" });
            }
          }, 150);
        }

        if (results.length === 0) setConfigSectionOpen(true);
      } catch {
        toast.error("Failed to load country configurations.");
      } finally {
        setIsLoadingConfigs(false);
        hasFetchedRef.current = true;
      }
    },
    [routeGroupId, routeGroup, moduleName, initialCountryName, fetchNetworkCodesForCountry],
  );

  const fetchSectionRoutes = useCallback(
    async (countryId: string) => {
      if (!routeGroup) return;
      setSections((prev) =>
        prev.map((s) =>
          String(s.config.country) === countryId ? { ...s, loading: true } : s,
        ),
      );
      try {
        const res = await getCustomRoutesApi(moduleName, 1, 200, {
          ...(routeGroupId ? { routeGroup: routeGroupId } : { routeGroup__name: routeGroup }),
          country: countryId,
        });
        const fetchedRoutes = res.results || [];
        setSections((prev) =>
          prev.map((s) =>
            String(s.config.country) === countryId
              ? { ...s, routes: fetchedRoutes, loading: false }
              : s,
          ),
        );
      } catch {
        toast.error("Failed to load routes.");
        setSections((prev) =>
          prev.map((s) =>
            String(s.config.country) === countryId ? { ...s, loading: false } : s,
          ),
        );
      }
    },
    [routeGroup, moduleName, routeGroupId],
  );

  useEffect(() => {
    if (!isOpen) {
      setSections([]);
      setNetworkCodesByCountry({});
      setSectionFilters({});
      setSectionErrors({});
      setCountrySearchTerm("");
      setIsLoadingConfigs(false);
      hasFetchedRef.current = false;
      setSelectedMncByRoute({});
      return;
    }
    hasFetchedRef.current = false;
    fetchConfigs();
    getCountriesApi("country", 1, 1000)
      .then((res: any) => {
        const list = res.results || (Array.isArray(res) ? res : []);
        const isoMap: Record<string, string> = {};
        setCountryOptions(
          list.map((c: any) => {
            if (c.iso2) isoMap[String(c.id)] = c.iso2;
            return {
              label: c.name,
              value: String(c.id),
              ...(c.iso2 ? { icon: <CountryFlag iso2={c.iso2} /> } : {})
            };
          }),
        );
        setCountryIsoMap(isoMap);
      })
      .catch(() => { });
    getVendorsApi("vendor", 1, 1000)
      .then((res: any) => {
        const list = res.results || (Array.isArray(res) ? res : []);
        setVendorOptions(list.map((v: any) => ({ label: v.profileName || v.name, value: String(v.id) })));
      })
      .catch(() => { });
  }, [isOpen, routeGroupId, fetchConfigs]);

  const toggleSection = (countryId: string) => {
    let willOpen = false;
    setSections((prev) =>
      prev.map((s) => {
        const isTarget = String(s.config.country) === countryId;
        if (isTarget) {
          willOpen = !s.isOpen;
          if (willOpen && s.routes.length === 0 && !s.loading) {
            fetchSectionRoutes(countryId);
          }
          return { ...s, isOpen: willOpen };
        }
        return { ...s, isOpen: false };
      }),
    );
    const section = sections.find((s) => String(s.config.country) === countryId);
    if (section && section.config.countryName) {
      fetchNetworkCodesForCountry(countryId, section.config.countryName);
    }
  };

  const handleCountryChipClick = (countryId: string) => {
    const current = sections.find((s) => String(s.config.country) === countryId);
    const willOpen = !current?.isOpen;
    toggleSection(countryId);
    if (willOpen) {
      setTimeout(() => {
        const el = document.getElementById(`country-section-${countryId}`);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
      }, 100);
    }
  };

  const configuredIds = new Set(sections.map((s) => String(s.config.country)));
  const availableCountries = countryOptions.filter((o) => !configuredIds.has(o.value));

  const handleAddConfig = async () => {
    if (!newCountry) return toast.error("Select a country.");
    if (!routeGroupId) return toast.error("Route group not identified.");

    let parsedLimit: string | null = null;
    if (newLowCostPolicy && newLowCostPolicyLimit.trim() !== "") {
      const limitVal = parseFloat(newLowCostPolicyLimit);
      if (isNaN(limitVal) || limitVal < 0 || limitVal > 100) {
        return toast.error("Low Cost Policy Limit must be between 0 and 100.");
      }
      parsedLimit = String(limitVal);
    }

    const targetCountryId = String(newCountry);
    setIsAddingConfig(true);
    try {
      await createRouteGroupCountryApi(
        {
          routeGroup: routeGroupId,
          country: Number(newCountry),
          routingType: newRoutingType as "PRIORITY" | "PERCENTAGE",
          status: newConfigStatus as "ACTIVE" | "INACTIVE",
          lowCostPolicy: newLowCostPolicy,
          lowCostPolicyLimit: parsedLimit,
        },
        moduleName,
      );
      toast.success("Country added successfully.");
      setNewCountry("");
      setNewRoutingType("PRIORITY");
      setNewConfigStatus("ACTIVE");
      setNewLowCostPolicy(false);
      setNewLowCostPolicyLimit("");
      fetchConfigs({ openCountryId: targetCountryId, silent: true });
    } catch (err: any) {
      const data = err.response?.data;
      if (data && typeof data === "object" && !Array.isArray(data)) {
        Object.entries(data).forEach(([k, msgs]) =>
          toast.error(`${k}: ${Array.isArray(msgs) ? msgs[0] : String(msgs)}`),
        );
      } else {
        toast.error("Failed to add country.");
      }
    } finally {
      setIsAddingConfig(false);
    }
  };

  const handleDeleteConfig = async () => {
    if (!deleteConfigData) return;
    try {
      await deleteRouteGroupCountryApi(deleteConfigData.id, moduleName);
      toast.success(`Country ${deleteConfigData.countryName} removed successfully.`);
      setDeleteConfigData(null);
      fetchConfigs({ silent: true });
    } catch {
      toast.error("Failed to remove country.");
    }
  };

  const handleChangeRoutingType = async (
    section: Section,
    newVal: "PRIORITY" | "PERCENTAGE"
  ) => {
    const countryId = String(section.config.country);
    if (section.config.routingType === newVal) return;

    // If the country has no routes yet, persist the routingType change immediately
    // (just like LCP toggle) so the user isn't stuck with no Save button and
    // subsequent "+ Add Route" calls match the backend's routingType.
    if (section.routes.length === 0 && section.newRows.length === 0 && section.config.id) {
      try {
        const updated = await updateRouteGroupCountryApi(
          section.config.id,
          { routingType: newVal },
          moduleName
        );
        setSections((prev) =>
          prev.map((s) =>
            String(s.config.country) === countryId ? { ...s, config: updated } : s
          )
        );
        toast.success(
          `Routing type changed to ${newVal === "PERCENTAGE" ? "Percentage" : "Priority"} for ${section.config.countryName}.`
        );
      } catch {
        toast.error("Failed to update routing type.");
      }
      return;
    }

    setSections((prev) =>
      prev.map((s) => {
        if (String(s.config.country) === countryId) {
          return {
            ...s,
            config: { ...s.config, routingType: newVal },
            routes: s.routes.map((r) => ({ ...r, isModified: true })),
          };
        }
        return s;
      })
    );
  };

  const handleToggleLowCostPolicy = async (config: RouteGroupCountryData, newValue: boolean) => {
    if (!config.id) return;
    try {
      const updated = await updateRouteGroupCountryApi(config.id, { lowCostPolicy: newValue }, moduleName);
      setSections(prev => prev.map(s => String(s.config.country) === String(config.country) ? { ...s, config: updated } : s));
      toast.success(`Low Cost Policy ${newValue ? 'enabled' : 'disabled'} for ${config.countryName}.`);
    } catch {
      toast.error("Failed to update Low Cost Policy.");
    }
  };

  const handleUpdateLowCostPolicyLimit = async (config: RouteGroupCountryData, limit: string) => {
    if (!config.id) return;
    try {
      const parsed = limit.trim() === "" ? null : limit;
      const updated = await updateRouteGroupCountryApi(config.id, { lowCostPolicyLimit: parsed }, moduleName);
      setSections(prev => prev.map(s => String(s.config.country) === String(config.country) ? { ...s, config: updated } : s));
      toast.success(`Low Cost Policy Limit updated for ${config.countryName}.`);
    } catch {
      toast.error("Failed to update Low Cost Policy Limit.");
    }
  };

  const handleDeleteRoute = async () => {
    if (!deleteRouteData) return;
    try {
      await deleteCustomRouteApi(deleteRouteData.id, moduleName);
      toast.success("Route deleted successfully.");
      fetchSectionRoutes(deleteRouteData.countryId);
      setDeleteRouteData(null);
      setSelectedRoute(null);
    } catch {
      toast.error("Failed to delete route.");
    }
  };

  const fetchInlineVendorRate = async (countryId: string, rowId: string, rowData: NewRow) => {
    if (!rowData.MCC || !rowData.MNC || !rowData.terminatingVendor) {
      setSections((prev) =>
        prev.map((s) =>
          String(s.config.country) === countryId
            ? {
              ...s,
              newRows: s.newRows.map((r) =>
                r._id === rowId ? { ...r, vendorRate: undefined } : r,
              ),
            }
            : s,
        ),
      );
      return;
    }

    try {
      const vendParams: any = {
        terminatingVendor: rowData.terminatingVendor,
        MCC: rowData.MCC,
      };
      if (rowData.MNC && rowData.MNC !== "ALL") {
        vendParams.MNC = rowData.MNC;
      }
      const res = await findVendorRateApi(vendParams);
      const results = res.results || (Array.isArray(res) ? res : []);
      const matchedRate = results.length > 0 ? String(results[0].rate) : "N/A";
      const matchedCurrency = results.length > 0 ? results[0].currencyCode : "";
      const matchedRateBase = results.length > 0 && results[0].rateBase !== undefined ? String(results[0].rateBase) : undefined;
      const matchedBaseCurrency = results.length > 0 ? results[0].baseCurrencyCode : undefined;
      const allVendorRates = results.length > 1 ? results.map((r: any) => ({ MNC: r.MNC || r.mnc || rowData.MNC, rate: r.rate })) : undefined;

      setSections((prev) =>
        prev.map((s) =>
          String(s.config.country) === countryId
            ? {
              ...s,
              newRows: s.newRows.map((r) =>
                r._id === rowId ? { ...r, vendorRate: matchedRate, vendorCurrencyCode: matchedCurrency, vendorRateBase: matchedRateBase, baseCurrencyCode: matchedBaseCurrency || r.baseCurrencyCode, allVendorRates } : r,
              ),
            }
            : s,
        ),
      );
    } catch (err) {
      console.error("Failed to fetch inline rate:", err);
      setSections((prev) =>
        prev.map((s) =>
          String(s.config.country) === countryId
            ? {
              ...s,
              newRows: s.newRows.map((r) =>
                r._id === rowId ? { ...r, vendorRate: "Error" } : r,
              ),
            }
            : s,
        ),
      );
    }
  };

  const fetchInlineCustomerRate = async (countryId: string, rowId: string, rowData: NewRow) => {
    if (!rowData.MCC || !rowData.MNC || !routeGroup) {
      setSections((prev) =>
        prev.map((s) =>
          String(s.config.country) === countryId
            ? {
              ...s,
              newRows: s.newRows.map((r) =>
                r._id === rowId ? { ...r, customerRate: undefined } : r,
              ),
            }
            : s,
        ),
      );
      return;
    }

    try {
      const custParams: any = {
        routeGroupName: routeGroup,
        MCC: rowData.MCC,
      };
      if (rowData.MNC && rowData.MNC !== "ALL") {
        custParams.MNC = rowData.MNC;
      }
      const res = await findCustomerRateApi(custParams);
      const results = res.results || (Array.isArray(res) ? res : []);
      const matchedRate = results.length > 0 ? String(results[0].rate) : "N/A";
      const matchedCurrency = results.length > 0 ? results[0].currencyCode : "";
      const matchedRateBase = results.length > 0 && results[0].rateBase !== undefined ? String(results[0].rateBase) : undefined;
      const matchedBaseCurrency = results.length > 0 ? results[0].baseCurrencyCode : undefined;
      const allCustomerRates = results.length > 1 ? results.map((r: any) => ({ MNC: r.MNC || r.mnc || rowData.MNC, rate: r.rate })) : undefined;

      setSections((prev) =>
        prev.map((s) =>
          String(s.config.country) === countryId
            ? {
              ...s,
              newRows: s.newRows.map((r) =>
                r._id === rowId ? { ...r, customerRate: matchedRate, customerCurrencyCode: matchedCurrency, customerRateBase: matchedRateBase, baseCurrencyCode: matchedBaseCurrency || r.baseCurrencyCode, allCustomerRates } : r,
              ),
            }
            : s,
        ),
      );
    } catch (err) {
      console.error("Failed to fetch inline customer rate:", err);
      setSections((prev) =>
        prev.map((s) =>
          String(s.config.country) === countryId
            ? {
              ...s,
              newRows: s.newRows.map((r) =>
                r._id === rowId ? { ...r, customerRate: "Error" } : r,
              ),
            }
            : s,
        ),
      );
    }
  };

  const addRow = (countryId: string) => {
    setSectionErrors((prev) => ({ ...prev, [countryId]: "" }));

    setSections((prev) =>
      prev.map((s) => {
        if (String(s.config.country) !== countryId) return s;

        const codes = networkCodesByCountry[countryId];
        const row = emptyRow();

        if (codes?.mccOptions.length === 1) {
          row.MCC = codes.mccOptions[0].value;
        } else if (s.newRows.length > 0 && s.newRows[0].MCC) {
          row.MCC = s.newRows[0].MCC;
        } else if (s.routes.length > 0 && s.routes[0].MCC) {
          row.MCC = String(s.routes[0].MCC);
        }

        const isPercentage = s.config.routingType === "PERCENTAGE";
        const groupTotals = new Map<string, number>();

        s.routes.filter(r => r.status === "ACTIVE").forEach(r => {
          const k = normalizeKey(r.MCC, r.MNC);
          groupTotals.set(k, (groupTotals.get(k) || 0) + Number(r.trafficPercentage || 0));
        });
        s.newRows.forEach(r => {
          const k = normalizeKey(r.MCC, r.MNC);
          groupTotals.set(k, (groupTotals.get(k) || 0) + Number(r.trafficPercentage || 0));
        });

        let candidateMnc = "";
        if (row.MCC && codes?.mncOptions) {
          if (s.newRows.length > 0 && s.newRows[0].MNC) {
            const lastMnc = s.newRows[0].MNC;
            const k = normalizeKey(row.MCC, lastMnc);
            const total = groupTotals.get(k) || 0;
            if (!isPercentage || total < 100) {
              candidateMnc = lastMnc;
            }
          }

          if (!candidateMnc) {
            const validOpt = codes.mncOptions.find((opt) => {
              const k = normalizeKey(row.MCC, opt.value);
              const total = groupTotals.get(k) || 0;
              return !isPercentage || total < 100;
            });
            if (validOpt) {
              candidateMnc = validOpt.value;
            } else if (codes.mncOptions.length > 0) {
              candidateMnc = codes.mncOptions[0].value;
            }
          }
        }

        row.MNC = candidateMnc;
        if (candidateMnc && codes?.brandMap) {
          row.network = codes.brandMap[candidateMnc] || "";
        }

        if (!isPercentage) {
          if (row.MCC && row.MNC) {
            const sameMncPriorities = [
              ...s.routes.filter(r => normalizeKey(r.MCC, r.MNC) === normalizeKey(row.MCC, row.MNC)),
              ...s.newRows.filter(r => normalizeKey(r.MCC, r.MNC) === normalizeKey(row.MCC, row.MNC)),
            ].map(r => Number(r.priority) || 0);

            const maxPriority = sameMncPriorities.length > 0 ? Math.max(...sameMncPriorities) : 0;
            row.priority = String(maxPriority + 1);
          } else {
            row.priority = "1";
          }
        }

        if (row.MCC && row.MNC) {
          const targetGroupKey = normalizeKey(row.MCC, row.MNC);
          setCollapsedGroups((prev) => {
            const next = new Set(prev);
            next.delete(`${countryId}-${targetGroupKey}`);
            return next;
          });
          setTimeout(() => {
            fetchInlineCustomerRate(countryId, row._id, row);
          }, 0);
        }

        return { ...s, isOpen: true, newRows: [row, ...s.newRows] };
      }),
    );
  };

  const updateExistingRoute = (countryId: string, routeId: number, field: string, value: string) => {
    setSections((prev) =>
      prev.map((s) => {
        if (String(s.config.country) !== countryId) return s;
        return {
          ...s,
          routes: s.routes.map((r) =>
            r.id === routeId
              ? { ...r, [field]: value, isModified: true }
              : r
          ),
        };
      })
    );
  };

  const updateRow = (countryId: string, rowId: string, field: keyof NewRow, value: string) => {
    setSectionErrors((prev) => ({ ...prev, [countryId]: "" }));

    setSections((prev) =>
      prev.map((s) => {
        if (String(s.config.country) !== countryId) return s;
        const isPercentage = s.config.routingType === "PERCENTAGE";

        const updatedRows = s.newRows.map((r) => {
          if (r._id === rowId) {
            const updatedRow = { ...r, [field]: value };
            if (field === "MNC") {
              const codes = networkCodesByCountry[countryId];
              if (codes?.brandMap) {
                updatedRow.network = codes.brandMap[value] || "";
              }
            }
            if (field === "MCC" || field === "MNC" || field === "terminatingVendor") {
              fetchInlineVendorRate(countryId, rowId, updatedRow);
            }
            if (field === "MCC" || field === "MNC") {
              fetchInlineCustomerRate(countryId, rowId, updatedRow);
            }

            if (!isPercentage && (field === "MNC" || field === "MCC")) {
              const targetMcc = field === "MCC" ? value : updatedRow.MCC;
              const targetMnc = field === "MNC" ? value : updatedRow.MNC;
              if (targetMcc && targetMnc) {
                const sameMncPriorities = [
                  ...s.routes.filter(item => normalizeKey(item.MCC, item.MNC) === normalizeKey(targetMcc, targetMnc)),
                  ...s.newRows.filter(item => item._id !== rowId && normalizeKey(item.MCC, item.MNC) === normalizeKey(targetMcc, targetMnc)),
                ].map(item => Number(item.priority) || 0);

                const maxP = sameMncPriorities.length > 0 ? Math.max(...sameMncPriorities) : 0;
                updatedRow.priority = String(maxP + 1);
              }
            }

            return updatedRow;
          }
          return r;
        });

        return { ...s, newRows: updatedRows };
      }),
    );
  };

  const removeRow = (countryId: string, rowId: string) => {
    setSectionErrors((prev) => ({ ...prev, [countryId]: "" }));
    setSections((prev) =>
      prev.map((s) =>
        String(s.config.country) === countryId
          ? { ...s, newRows: s.newRows.filter((r) => r._id !== rowId) }
          : s,
      ),
    );
  };

  const handleLocalRouteSave = (updatedData: {
    trafficPercentage?: number;
    terminatingVendor?: number;
    status: string;
  }) => {
    if (!editingRouteData || !selectedRouteCountryId) return;

    setSections((prev) =>
      prev.map((s) => {
        if (String(s.config.country) !== selectedRouteCountryId) return s;

        return {
          ...s,
          routes: s.routes.map((r) =>
            r.id === editingRouteData.id
              ? {
                ...r,
                ...(updatedData.trafficPercentage !== undefined ? { trafficPercentage: updatedData.trafficPercentage } : {}),
                ...(updatedData.terminatingVendor !== undefined ? { terminatingVendor: updatedData.terminatingVendor } : {}),
                status: updatedData.status as any,
                isModified: true,
              }
              : r
          ),
        };
      })
    );
  };

  const saveGroupRows = async (countryId: string, targetGroupKey?: string) => {
    setSectionErrors((prev) => ({ ...prev, [countryId]: "" }));

    const section = sections.find((s) => String(s.config.country) === countryId);
    if (!section) return;

    const isPercentage = section.config.routingType === "PERCENTAGE";
    const isVolume = section.config.routingType === "VOLUME";

    const targetNewRows = targetGroupKey
      ? section.newRows.filter((r) => normalizeKey(r.MCC, r.MNC) === targetGroupKey)
      : section.newRows;

    const targetModifiedRoutes = targetGroupKey
      ? section.routes.filter((r) => (r as any).isModified && normalizeKey(r.MCC, r.MNC) === targetGroupKey)
      : section.routes.filter((r) => (r as any).isModified);

    if (targetNewRows.length === 0 && targetModifiedRoutes.length === 0) return;

    for (let idx = 0; idx < targetNewRows.length; idx++) {
      const row = targetNewRows[idx];
      const rowNum = idx + 1;

      if (!row.MCC) {
        const errorMsg = `Row #${rowNum}: MCC is required.`;
        setSectionErrors((prev) => ({ ...prev, [countryId]: errorMsg }));
        toast.error(errorMsg);
        return;
      }
      if (!row.MNC) {
        const errorMsg = `Row #${rowNum}: MNC is required.`;
        setSectionErrors((prev) => ({ ...prev, [countryId]: errorMsg }));
        toast.error(errorMsg);
        return;
      }
      if (!row.terminatingVendor) {
        const errorMsg = `Row #${rowNum}: Terminating Vendor is required.`;
        setSectionErrors((prev) => ({ ...prev, [countryId]: errorMsg }));
        toast.error(errorMsg);
        return;
      }
      if (isPercentage && (row.trafficPercentage == null || String(row.trafficPercentage).trim() === "" || isNaN(Number(row.trafficPercentage)) || Number(row.trafficPercentage) < 0 || Number(row.trafficPercentage) > 100)) {
        const errorMsg = `Row #${rowNum}: Traffic Percentage is required (0 to 100).`;
        setSectionErrors((prev) => ({ ...prev, [countryId]: errorMsg }));
        toast.error(errorMsg);
        return;
      }
      if (!isPercentage && !row.priority) {
        const errorMsg = `Row #${rowNum}: Priority is required.`;
        setSectionErrors((prev) => ({ ...prev, [countryId]: errorMsg }));
        toast.error(errorMsg);
        return;
      }
      if (isVolume && (row.trafficVolume == null || String(row.trafficVolume).trim() === "" || isNaN(Number(row.trafficVolume)) || Number(row.trafficVolume) < 1)) {
        const errorMsg = `Row #${rowNum}: Traffic Volume (>= 1) is required.`;
        setSectionErrors((prev) => ({ ...prev, [countryId]: errorMsg }));
        toast.error(errorMsg);
        return;
      }
    }

    for (let idx = 0; idx < targetModifiedRoutes.length; idx++) {
      const route = targetModifiedRoutes[idx];
      const vendorMatch = vendorOptions.find((v) => String(v.value) === String(route.terminatingVendor));
      const routeLabel = route.name || vendorMatch?.label || `Route #${route.id}`;

      if (isPercentage && (route.trafficPercentage == null || String(route.trafficPercentage).trim() === "" || isNaN(Number(route.trafficPercentage)) || Number(route.trafficPercentage) < 0 || Number(route.trafficPercentage) > 100)) {
        const errorMsg = `${routeLabel}: Traffic Percentage is required (0 to 100).`;
        setSectionErrors((prev) => ({ ...prev, [countryId]: errorMsg }));
        toast.error(errorMsg);
        return;
      }
      if (!isPercentage && !route.priority) {
        const errorMsg = `${routeLabel}: Priority is required.`;
        setSectionErrors((prev) => ({ ...prev, [countryId]: errorMsg }));
        toast.error(errorMsg);
        return;
      }
      if (isVolume && route.status !== "INACTIVE" && (route.trafficVolume == null || String(route.trafficVolume).trim() === "" || isNaN(Number(route.trafficVolume)) || Number(route.trafficVolume) < 1)) {
        const errorMsg = `${routeLabel}: Traffic Volume (>= 1) is required.`;
        setSectionErrors((prev) => ({ ...prev, [countryId]: errorMsg }));
        toast.error(errorMsg);
        return;
      }
    }

    if (isPercentage) {
      // In Percentage mode, all active groups in the entire country must sum to 100% and have valid percentages (0 to 100)
      const allActiveRoutesInCountry = section.routes.filter(r => r.status === "ACTIVE");
      const allNewRowsInCountry = section.newRows.filter(r => r.status !== "INACTIVE");

      for (const route of allActiveRoutesInCountry) {
        if (route.trafficPercentage == null || String(route.trafficPercentage).trim() === "" || isNaN(Number(route.trafficPercentage)) || Number(route.trafficPercentage) < 0 || Number(route.trafficPercentage) > 100) {
          const groupLabel = formatGroupKeyLabel(normalizeKey(route.MCC, route.MNC));
          const vendorMatch = vendorOptions.find((v) => String(v.value) === String(route.terminatingVendor));
          const routeLabel = route.name || vendorMatch?.label || `Route #${route.id}`;
          const errorMsg = `${groupLabel} (${routeLabel}): Traffic percentage is required (0% to 100%).`;
          setSectionErrors((prev) => ({ ...prev, [countryId]: errorMsg }));
          toast.error(errorMsg);
          return;
        }
      }

      for (let idx = 0; idx < allNewRowsInCountry.length; idx++) {
        const row = allNewRowsInCountry[idx];
        if (row.trafficPercentage == null || String(row.trafficPercentage).trim() === "" || isNaN(Number(row.trafficPercentage)) || Number(row.trafficPercentage) < 0 || Number(row.trafficPercentage) > 100) {
          const groupLabel = formatGroupKeyLabel(normalizeKey(row.MCC, row.MNC));
          const errorMsg = `${groupLabel} (New Row #${idx + 1}): Traffic percentage is required (0% to 100%).`;
          setSectionErrors((prev) => ({ ...prev, [countryId]: errorMsg }));
          toast.error(errorMsg);
          return;
        }
      }

      const groups = new Map<string, number>();
      allActiveRoutesInCountry.forEach(r => {
        const key = normalizeKey(r.MCC, r.MNC);
        groups.set(key, (groups.get(key) || 0) + Number(r.trafficPercentage || 0));
      });

      allNewRowsInCountry.forEach(r => {
        const key = normalizeKey(r.MCC, r.MNC);
        groups.set(key, (groups.get(key) || 0) + Number(r.trafficPercentage || 0));
      });

      for (const [key, total] of groups.entries()) {
        const groupLabel = formatGroupKeyLabel(key);
        if (total > 100) {
          const errorMsg = `${groupLabel}: Total is ${total}% (${total - 100}% over limit). All MNC groups in this country must total 100%.`;
          setSectionErrors((prev) => ({ ...prev, [countryId]: errorMsg }));
          toast.error(errorMsg);
          return;
        }
        if (total < 100) {
          const errorMsg = `${groupLabel}: Total is ${total}% (${100 - total}% remaining). All MNC groups in this country must total 100% before saving.`;
          setSectionErrors((prev) => ({ ...prev, [countryId]: errorMsg }));
          toast.error(errorMsg);
          return;
        }
      }
    } else {
      // In Priority mode, all active routes and rows in the entire country must have priority, and priorities within each MNC group must be unique
      const allActiveRoutesInCountry = section.routes.filter(r => r.status === "ACTIVE");
      const allNewRowsInCountry = section.newRows.filter(r => r.status !== "INACTIVE");

      for (const route of allActiveRoutesInCountry) {
        if (!route.priority || Number(route.priority) <= 0) {
          const groupLabel = formatGroupKeyLabel(normalizeKey(route.MCC, route.MNC));
          const vendorMatch = vendorOptions.find((v) => String(v.value) === String(route.terminatingVendor));
          const routeLabel = route.name || vendorMatch?.label || `Route #${route.id}`;
          const errorMsg = `${groupLabel} (${routeLabel}): Priority is required. All MNC groups in this country must be valid before saving.`;
          setSectionErrors((prev) => ({ ...prev, [countryId]: errorMsg }));
          toast.error(errorMsg);
          return;
        }
      }

      for (let idx = 0; idx < allNewRowsInCountry.length; idx++) {
        const row = allNewRowsInCountry[idx];
        if (!row.priority || Number(row.priority) <= 0) {
          const groupLabel = formatGroupKeyLabel(normalizeKey(row.MCC, row.MNC));
          const errorMsg = `${groupLabel} (New Row #${idx + 1}): Priority is required. All MNC groups in this country must be valid before saving.`;
          setSectionErrors((prev) => ({ ...prev, [countryId]: errorMsg }));
          toast.error(errorMsg);
          return;
        }
      }

      const priorityGroups = new Map<string, Set<number>>();
      const checkPriorityDuplicate = (r: any) => {
        if (r.status !== "INACTIVE") {
          const key = normalizeKey(r.MCC, r.MNC);
          if (!priorityGroups.has(key)) priorityGroups.set(key, new Set());
          const pVal = Number(r.priority);
          
          if (priorityGroups.get(key)!.has(pVal)) {
            const groupLabel = formatGroupKeyLabel(key);
            const errorMsg = `${groupLabel}: Priority ${pVal} is duplicated. Priorities must be unique.`;
            setSectionErrors((prev) => ({ ...prev, [countryId]: errorMsg }));
            toast.error(errorMsg);
            return false;
          }
          priorityGroups.get(key)!.add(pVal);
        }
        return true;
      };

      for (const r of allActiveRoutesInCountry) {
        if (!checkPriorityDuplicate(r)) return;
      }
      for (const r of allNewRowsInCountry) {
        if (!checkPriorityDuplicate(r)) return;
      }

      if (isVolume) {
        for (const route of allActiveRoutesInCountry) {
          if (route.trafficVolume == null || String(route.trafficVolume).trim() === "" || Number(route.trafficVolume) < 1) {
            const groupLabel = formatGroupKeyLabel(normalizeKey(route.MCC, route.MNC));
            const routeLabel = route.name || `Route #${route.id}`;
            const errorMsg = `${groupLabel} (${routeLabel}): Traffic volume (>= 1) is required.`;
            setSectionErrors((prev) => ({ ...prev, [countryId]: errorMsg }));
            toast.error(errorMsg);
            return;
          }
        }
        for (let idx = 0; idx < allNewRowsInCountry.length; idx++) {
          const row = allNewRowsInCountry[idx];
          if (row.trafficVolume == null || String(row.trafficVolume).trim() === "" || Number(row.trafficVolume) < 1) {
            const groupLabel = formatGroupKeyLabel(normalizeKey(row.MCC, row.MNC));
            const errorMsg = `${groupLabel} (New Row #${idx + 1}): Traffic volume (>= 1) is required.`;
            setSectionErrors((prev) => ({ ...prev, [countryId]: errorMsg }));
            toast.error(errorMsg);
            return;
          }
        }
      }
    }

    setSections((prev) =>
      prev.map((s) => (String(s.config.country) === countryId ? { ...s, saving: true } : s)),
    );

    try {
      // 1. Update modified existing routes first so reductions in percentage are committed to DB before adding new routes
      if (targetModifiedRoutes.length > 0) {
        const payload = targetModifiedRoutes.map((route) => ({
          id: route.id,
          name: route.name,
          routeGroup: routeGroupId || undefined,
          routeGroupName: routeGroup,
          country: Number(countryId),
          MCC: route.MCC,
          MNC: route.MNC,
          terminatingVendor: Number(route.terminatingVendor),
          routingType: section.config.routingType,
          status: route.status,
          ...(isPercentage
            ? { trafficPercentage: Number(route.trafficPercentage) }
            : isVolume
              ? { priority: Number(route.priority), trafficVolume: Number(route.trafficVolume) }
              : { priority: Number(route.priority) }),
        }));
        
        await bulkUpdateCustomRouteApi(payload, moduleName);
      }

      // 2. Create new routes now that capacity has been freed up in the database
      if (targetNewRows.length > 0) {
        const payloads = targetNewRows.map((row) => ({
          name: routeGroup,
          routeGroup: routeGroupId || undefined,
          country: Number(countryId),
          MCC: row.MCC,
          MNC: row.MNC,
          network: row.network,
          terminatingVendor: Number(row.terminatingVendor),
          routingType: section.config.routingType,
          ...(isPercentage
            ? { trafficPercentage: Number(row.trafficPercentage) }
            : isVolume
              ? { priority: Number(row.priority), trafficVolume: Number(row.trafficVolume) }
              : { priority: Number(row.priority) }),
          status: row.status,
        }));

        await createCustomRouteApi(
          payloads.length === 1 ? payloads[0] : payloads,
          moduleName
        );
      }

      // 3. Update route group country configuration if needed
      if (section.config.id) {
        await updateRouteGroupCountryApi(
          section.config.id,
          { routingType: section.config.routingType },
          moduleName
        );
      }
      toast.success("Route changes saved successfully.");

      const affectedGroupKeys = new Set<string>();
      if (targetGroupKey) {
        affectedGroupKeys.add(targetGroupKey);
      }
      targetNewRows.forEach((r) => affectedGroupKeys.add(normalizeKey(r.MCC, r.MNC)));
      targetModifiedRoutes.forEach((r) => affectedGroupKeys.add(normalizeKey(r.MCC, r.MNC)));

      setCollapsedGroups((prev) => {
        const next = new Set(prev);
        affectedGroupKeys.forEach((gk) => next.delete(`${countryId}-${gk}`));
        return next;
      });

      setSections((prev) =>
        prev.map((s) => {
          if (String(s.config.country) !== countryId) return s;
          return {
            ...s,
            isOpen: true,
            newRows: targetGroupKey
              ? s.newRows.filter((r) => normalizeKey(r.MCC, r.MNC) !== targetGroupKey)
              : [],
            saving: false,
          };
        }),
      );
      setSectionErrors((prev) => ({ ...prev, [countryId]: "" }));
      fetchSectionRoutes(countryId);
    } catch (err: any) {
      const data = err.response?.data;
      let errorMsg = "Failed to save routes.";

      if (data && typeof data === "object" && !Array.isArray(data)) {
        const formattedErrs = Object.entries(data).map(
          ([k, msgs]) => `${k}: ${Array.isArray(msgs) ? msgs[0] : String(msgs)}`
        );
        errorMsg = formattedErrs.join(" | ");
      } else if (typeof data === "string") {
        if (data.includes("<!DOCTYPE") || data.includes("<html")) {
          const match = data.match(/<title>(.*?)<\/title>/i);
          errorMsg = match
            ? match[1].replace(/&quot;/g, '"').replace(/&#x27;/g, "'")
            : "Server error occurred while saving routes.";
        } else {
          errorMsg = data;
        }
      }

      setSectionErrors((prev) => ({ ...prev, [countryId]: errorMsg }));
      toast.error(errorMsg);

      setSections((prev) =>
        prev.map((s) =>
          String(s.config.country) === countryId ? { ...s, saving: false } : s,
        ),
      );
    }
  };

  const filteredSections = sections.filter((s) => {
    const matchesType = configFilter === "ALL" || s.config.routingType === configFilter;
    const matchesCountrySearch =
      !countrySearchTerm.trim() ||
      (s.config.countryName || "").toLowerCase().includes(countrySearchTerm.toLowerCase().trim());
    return matchesType && matchesCountrySearch;
  });

  const getOtherRoutesTotal = (countryId: string, currentRouteId?: number | string, mcc?: string, mnc?: string) => {
    if (!countryId) return 0;

    const targetCountryStr = typeof countryId === "object" ? String((countryId as any).id || (countryId as any).country || "") : String(countryId);

    const section = sections.find((s) => {
      const cfgCountryStr = typeof s.config.country === "object" ? String((s.config.country as any).id || (s.config.country as any).country || "") : String(s.config.country);
      return cfgCountryStr === targetCountryStr || String(s.config.country) === targetCountryStr;
    });

    if (!section) return 0;

    const targetRouteIdStr = currentRouteId != null ? String(currentRouteId) : "";

    return section.routes
      .filter((r) => {
        const rIdStr = r.id != null ? String(r.id) : "";
        const isSameRoute = rIdStr !== "" && rIdStr === targetRouteIdStr;
        const isActive = !r.status || String(r.status).toUpperCase() === "ACTIVE";
        const isSameMCCMNC = mcc && mnc ? normalizeKey(r.MCC, r.MNC) === normalizeKey(mcc, mnc) : true;
        return !isSameRoute && isActive && isSameMCCMNC;
      })
      .reduce((sum, r) => sum + Number(r.trafficPercentage || 0), 0);
  };

  const isItemMatchingFilters = (
    item: CustomRouteData | { isNew: true; row: NewRow },
    filters: Record<string, string>,
  ) => {
    const mcc = "isNew" in item ? item.row.MCC : String(item.MCC || "");
    const mnc = "isNew" in item ? item.row.MNC : String(item.MNC || "");
    const vendorId = "isNew" in item ? item.row.terminatingVendor : String(item.terminatingVendor || "");

    const vMatch = vendorOptions.find(v => String(v.value) === vendorId);
    const vendorName = "isNew" in item
      ? (vMatch?.label || "")
      : (vMatch?.label || (item as any).terminatingVendorProfileName || vendorId);

    const status = "isNew" in item ? item.row.status : String(item.status || "");

    const network = "isNew" in item ? (item.row.network || "") : ((item as any).network || "");
    const mncWithNetwork = `${mnc} ${network}`;

    if (filters.mcc && !mcc.toLowerCase().includes(filters.mcc.toLowerCase())) return false;
    if (filters.mnc && !mncWithNetwork.toLowerCase().includes(filters.mnc.toLowerCase())) return false;
    if (filters.vendor && !vendorName.toLowerCase().includes(filters.vendor.toLowerCase())) return false;
    if (filters.status && filters.status.trim() !== "" && status.toUpperCase() !== filters.status.toUpperCase()) return false;

    return true;
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title={`Manage Route Group: ${routeGroup || ""}`}
        className="max-w-full w-full relative min-w-0 !p-3.5 sm:!p-4.5"
      >
        {/* Top Right "All Types" Filter Dropdown beside Modal Close Button with Spacing */}
        <div className="absolute top-4 right-14 sm:right-16 z-30 w-36 config-filter-wrapper" onClick={(e) => e.stopPropagation()}>
          <Select
            label=""
            value={configFilter}
            onChange={(val) => setConfigFilter(val || "ALL")}
            options={configFilterOptions}
            placement="bottom"
          />
        </div>

        <div className="p-1 sm:p-2 flex flex-col gap-3 min-w-0 w-full">

          {/* Country Config (collapsible) - Matches FilterCard styling */}
          <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-card transition-all relative shrink-0">
            <button
              type="button"
              className={`w-full flex items-center justify-between px-3.5 py-2 text-xs sm:text-sm font-semibold text-gray-700 dark:text-gray-200 transition-colors select-none ${
                configSectionOpen
                  ? "bg-gray-50/70 dark:bg-gray-800/80 border-b border-gray-100 dark:border-gray-700 rounded-t-xl"
                  : "hover:bg-gray-50 dark:hover:bg-gray-800/60 rounded-xl"
              }`}
              onClick={() => setConfigSectionOpen((o) => !o)}
            >
              <span className="flex items-center gap-2 font-semibold text-gray-800 dark:text-gray-100">
                <Filter size={14} className="text-primary" />
                <span>Country Routing Configuration</span>
                {isOverallLoading ? (
                  <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 dark:bg-gray-800 text-gray-500">
                    <Loader2 size={12} className="animate-spin text-primary" />
                    Loading...
                  </span>
                ) : sections.length > 0 ? (
                  <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-primary/10 text-primary">
                    {sections.length} configured
                  </span>
                ) : (
                  <span className="text-xs text-amber-600 dark:text-amber-400 font-normal">
                    — Add a country to start
                  </span>
                )}
              </span>
              {configSectionOpen ? (
                <ChevronUp size={15} className="text-gray-400 dark:text-gray-500" />
              ) : (
                <ChevronDown size={15} className="text-gray-400 dark:text-gray-500" />
              )}
            </button>

            {configSectionOpen && (
              <div className="p-3.5 space-y-3 bg-white dark:bg-gray-800 rounded-b-xl">

                {/* ADD NEW CONFIG AREA */}
                {canCreate && availableCountries.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    <h4 className="text-xs font-semibold text-primary uppercase tracking-wide">Add Country Config</h4>
                    <div className="flex flex-wrap items-end gap-2.5">
                      <div className="w-56">
                        <Select label="Country" value={newCountry} onChange={setNewCountry} options={availableCountries} placeholder="Select Country" />
                      </div>
                      <div className="w-40">
                        <Select label="Routing Type" value={newRoutingType} onChange={setNewRoutingType} options={routingTypeOptions} />
                      </div>
                      <div className="w-32">
                        <Select label="Status" value={newConfigStatus} onChange={setNewConfigStatus} options={statusOptions} />
                      </div>
                      <div className="flex items-center h-[34px] ml-2">
                        <ToggleSwitch
                          label="Low Cost Policy"
                          checked={newLowCostPolicy}
                          onChange={(val) => {
                            setNewLowCostPolicy(val);
                            if (!val) setNewLowCostPolicyLimit("");
                          }}
                        />
                      </div>
                      {newLowCostPolicy && (
                        <div className="w-44">
                          <Input
                            label="Low Cost Policy Limit"
                            name="lowCostPolicyLimit"
                            type="number"
                            value={newLowCostPolicyLimit}
                            onChange={(e) => setNewLowCostPolicyLimit(e.target.value)}
                            placeholder="e.g. 5.00"
                            min="0"
                            max="100"
                            step="0.01"
                          />
                        </div>
                      )}
                      <Button
                        type="button"
                        variant="primary"
                        onClick={handleAddConfig}
                        disabled={isAddingConfig || !newCountry}
                        leftIcon={<Plus size={14} />}
                        className="h-[34px] text-xs sm:text-sm px-4"
                      >
                        {isAddingConfig ? "Adding…" : "Add Config"}
                      </Button>
                    </div>
                  </div>
                )}

                {canUpdate && availableCountries.length > 0 && (
                  <hr className="border-gray-200 dark:border-gray-700 my-0.5" />
                )}

                {/* CONFIGURED COUNTRIES PILLS */}
                <div className="flex flex-col gap-1.5">
                  {isOverallLoading ? (
                    <LoadingSpinner size="sm" text="Loading configurations..." className="py-4" />
                  ) : sections.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-1.5 max-h-56 overflow-y-auto p-1 pr-1.5 custom-scrollbar">
                      {/* Search box on the same line as the country pills (always expanded) */}
                      <div className="relative flex items-center w-full h-7">
                        <Search size={13} className="absolute left-2.5 text-gray-400 pointer-events-none" />
                        <input
                          type="text"
                          placeholder="Search country..."
                          value={countrySearchTerm}
                          onChange={(e) => setCountrySearchTerm(e.target.value)}
                          className="w-full h-full pl-7 pr-7 text-xs rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary dark:focus:border-primary dark:focus:ring-primary transition-colors"
                        />
                        {countrySearchTerm && (
                          <button
                            type="button"
                            onClick={() => setCountrySearchTerm("")}
                            className="absolute right-1.5 p-0.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded"
                            title="Clear"
                          >
                            <X size={12} />
                          </button>
                        )}
                      </div>

                      {/* Filtered Country Pills */}
                      {filteredSections.map((s) => {
                        const isSectionOpen = s.isOpen;
                        const isPercentage = s.config.routingType === "PERCENTAGE";
                        const isVolumeChip = s.config.routingType === "VOLUME";
                        const iso = countryIsoMap[String(s.config.country)];
                        return (
                          <div
                            key={s.config.id}
                            onClick={() => handleCountryChipClick(String(s.config.country))}
                            className={`w-full flex items-center justify-between min-w-0 h-7 px-2 rounded-md border text-xs font-medium cursor-pointer transition-all select-none ${
                              isPercentage
                                ? isSectionOpen
                                  ? "bg-purple-100 border-purple-500 text-purple-800 dark:bg-purple-900/40 dark:border-purple-400 dark:text-purple-200 ring-2 ring-purple-500/40 shadow-sm font-semibold"
                                  : "bg-purple-50 border-purple-200 text-purple-700 dark:bg-purple-900/20 dark:border-purple-700 dark:text-purple-300 hover:bg-purple-100/70 dark:hover:bg-purple-900/30"
                                : isVolumeChip
                                  ? isSectionOpen
                                    ? "bg-emerald-100 border-emerald-500 text-emerald-800 dark:bg-emerald-900/40 dark:border-emerald-400 dark:text-emerald-200 ring-2 ring-emerald-500/40 shadow-sm font-semibold"
                                    : "bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-900/20 dark:border-emerald-700 dark:text-emerald-300 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/30"
                                  : isSectionOpen
                                    ? "bg-blue-100 border-blue-500 text-blue-800 dark:bg-blue-900/40 dark:border-blue-400 dark:text-blue-200 ring-2 ring-blue-500/40 shadow-sm font-semibold"
                                    : "bg-blue-50 border-blue-200 text-blue-700 dark:bg-blue-900/20 dark:border-blue-700 dark:text-blue-300 hover:bg-blue-100/70 dark:hover:bg-blue-900/30"
                            }`}
                            title={isSectionOpen ? `Collapse ${s.config.countryName} routes` : `Expand ${s.config.countryName} routes`}
                          >
                            <span className="flex items-center gap-1.5 min-w-0 flex-1 mr-1">
                              {iso && (
                                <CountryFlag iso2={iso} />
                              )}
                              <span className="truncate">{s.config.countryName}</span>
                            </span>
                            <span className="flex items-center gap-1 shrink-0">
                              <span className="text-[10px] sm:text-[11px] opacity-60 font-normal">({s.config.routingType})</span>
                              {canUpdate && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setDeleteConfigData({ id: s.config.id!, countryName: s.config.countryName || "this country" });
                                  }}
                                  className="opacity-40 hover:opacity-100 transition-opacity p-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10"
                                  title={`Delete ${s.config.countryName} configuration`}
                                >
                                  <Trash2 size={11} />
                                </button>
                              )}
                            </span>
                          </div>
                        );
                      })}
                      {filteredSections.length === 0 && (
                        <div className="col-span-1 sm:col-span-2 md:col-span-3 text-xs text-gray-400 flex items-center px-2 py-1">
                          No countries match "{countrySearchTerm}".
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-center py-6 border border-dashed border-gray-200 dark:border-gray-700 rounded-lg">
                      <p className="text-sm text-gray-400">No countries configured yet.</p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Divider */}
          <div className="flex items-center gap-3 my-0.5 shrink-0">
            <span className="h-px flex-1 bg-gray-200 dark:bg-gray-700" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
              Routes by Country
            </span>
            <span className="h-px flex-1 bg-gray-200 dark:bg-gray-700" />
          </div>

          {/* Per-country sections */}
          <div className="flex flex-col gap-2.5 overflow-y-auto max-h-[65vh] min-w-0 w-full custom-scrollbar pr-1">
            {isOverallLoading ? (
              <LoadingSpinner
                text="Loading routes..."
                className="py-16 border border-dashed border-gray-200 dark:border-gray-700 rounded-lg"
              />
            ) : sections.length === 0 ? (
              <div className="text-center py-12 text-gray-400 dark:text-gray-500 text-sm border border-dashed border-gray-200 dark:border-gray-700 rounded-lg">
                No countries configured. Open <strong>Country Routing Configuration</strong> above to add one.
              </div>
            ) : filteredSections.length === 0 ? (
              <div className="text-center py-12 text-gray-400 dark:text-gray-500 text-sm border border-dashed border-gray-200 dark:border-gray-700 rounded-lg">
                No countries match the search filter.
              </div>
            ) : (
              filteredSections.map((section) => {
                const countryId = String(section.config.country);
                const isPercentage = section.config.routingType === "PERCENTAGE";
                const isVolume = section.config.routingType === "VOLUME";

                const mccOptions = networkCodesByCountry[countryId]?.mccOptions || [];
                const mncOptions = networkCodesByCountry[countryId]?.mncOptions || [];
                const brandMap = networkCodesByCountry[countryId]?.brandMap || {};

                const filters = sectionFilters[countryId] || {};
                const hasActiveFilters = Object.values(filters).some((v) => v.trim() !== "");
                const sectionError = sectionErrors[countryId];

                // Group items by MCC & MNC
                const mccMncGroupsMap = new Map<string, { total: number; items: (CustomRouteData | { isNew: true; row: NewRow })[] }>();

                section.newRows.forEach((row) => {
                  const key = normalizeKey(row.MCC, row.MNC);
                  if (!mccMncGroupsMap.has(key)) {
                    mccMncGroupsMap.set(key, { total: 0, items: [] });
                  }
                  const group = mccMncGroupsMap.get(key)!;
                  group.items.unshift({ isNew: true, row });
                  group.total += Number(row.trafficPercentage || 0);
                });

                section.routes.forEach((route) => {
                  const key = normalizeKey(route.MCC, route.MNC);
                  if (!mccMncGroupsMap.has(key)) {
                    mccMncGroupsMap.set(key, { total: 0, items: [] });
                  }
                  const group = mccMncGroupsMap.get(key)!;
                  group.items.push(route);
                  if (route.status === "ACTIVE") {
                    group.total += Number(route.trafficPercentage || 0);
                  }
                });

                const mccMncGroups = Array.from(mccMncGroupsMap.entries())
                  .map(([groupKey, groupData]) => {
                    const filteredItems = groupData.items.filter((item) =>
                      isItemMatchingFilters(item, filters)
                    );
                    return [groupKey, { ...groupData, items: filteredItems }] as [string, typeof groupData];
                  })
                  .filter(([_, groupData]) => !hasActiveFilters || groupData.items.length > 0);

                const usedVendors = new Map<string, Set<string>>();
                section.routes.filter(r => r.status === "ACTIVE").forEach(r => {
                  const key = normalizeKey(r.MCC, r.MNC);
                  if (!usedVendors.has(key)) usedVendors.set(key, new Set());
                  if (r.terminatingVendor != null) usedVendors.get(key)!.add(String(r.terminatingVendor));
                });
                // Validate entire country across ALL MNC groups
                let countryValidationError: string | null = null;
                for (const [gKey, gData] of mccMncGroupsMap.entries()) {
                  const gLabel = formatGroupKeyLabel(gKey);
                  const activeItems = gData.items.filter(item => {
                    const r = "isNew" in item ? item.row : item;
                    return r.status !== "INACTIVE";
                  });

                  if (activeItems.length === 0) continue;

                  if (isPercentage) {
                    const hasEmptyPct = activeItems.some(item => {
                      const r = "isNew" in item ? item.row : item;
                      return r.trafficPercentage == null || String(r.trafficPercentage).trim() === "" || isNaN(Number(r.trafficPercentage)) || Number(r.trafficPercentage) < 0 || Number(r.trafficPercentage) > 100;
                    });
                    if (hasEmptyPct) {
                      countryValidationError = `${gLabel}: All active routes must have traffic percentage specified (0% to 100%).`;
                      break;
                    }
                    if (gData.total !== 100) {
                      countryValidationError = `${gLabel}: Total is ${gData.total}% (${gData.total < 100 ? 100 - gData.total + '% remaining' : gData.total - 100 + '% over limit'}). All MNC groups must total 100%.`;
                      break;
                    }
                  } else {
                    // Priority or Volume mode
                    const seenP = new Set<number>();
                    for (const item of activeItems) {
                      const r = "isNew" in item ? item.row : item;
                      const p = r.priority != null && String(r.priority).trim() !== "" ? Number(r.priority) : 0;
                      if (!p || p <= 0) {
                        countryValidationError = `${gLabel}: All active routes must have priority specified.`;
                        break;
                      }
                      if (seenP.has(p)) {
                        countryValidationError = `${gLabel}: Priority ${p} is duplicated. Priorities must be unique.`;
                        break;
                      }
                      seenP.add(p);
                      if (isVolume) {
                        const vol = r.trafficVolume != null && String(r.trafficVolume).trim() !== "" ? Number(r.trafficVolume) : 0;
                        if (!vol || vol < 1 || !Number.isInteger(vol)) {
                          countryValidationError = `${gLabel}: All active routes must have a Traffic Volume of at least 1 segment.`;
                          break;
                        }
                      }
                    }
                    if (countryValidationError) break;
                  }
                }

                const canSaveInCountry = !countryValidationError;
                const sectionHasChanges = section.newRows.length > 0 || section.routes.some((r: any) => r.isModified);

                return (
                  <div
                    key={countryId}
                    id={`country-section-${countryId}`}
                    className="border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 overflow-hidden min-w-0 w-full shrink-0"
                  >
                    {/* Section header with Upper Bar Search Filters */}
                    <div
                      className={`flex items-center justify-between gap-2.5 px-3.5 py-2 cursor-pointer select-none transition-colors ${section.isOpen
                        ? "bg-gray-100 dark:bg-gray-700/60 rounded-t-lg"
                        : "bg-gray-50 dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg"
                        }`}
                      onClick={() => toggleSection(countryId)}
                    >
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="font-semibold text-sm text-gray-800 dark:text-gray-100 flex items-center gap-1.5">
                          {countryIsoMap[countryId] && (
                            <CountryFlag iso2={countryIsoMap[countryId]} />
                          )}
                          {section.config.countryName}
                        </span>
                        <div onClick={(e) => e.stopPropagation()} className="w-[140px]">
                          <Select
                            label=""
                            value={section.config.routingType}
                            onChange={(val) => {
                              if (!canUpdate) return;
                              handleChangeRoutingType(
                                section,
                                val as "PRIORITY" | "PERCENTAGE" | "VOLUME"
                              );
                            }}
                            options={routingTypeOptions}
                            disabled={!canUpdate}
                            clearable={false}
                          />
                        </div>
                        <div onClick={(e) => e.stopPropagation()} className="ml-1 flex items-center gap-2">
                          <ToggleSwitch
                            label="LCP"
                            checked={section.config.lowCostPolicy || false}
                            onChange={(val) => canUpdate && handleToggleLowCostPolicy(section.config, val)}
                            disabled={!canUpdate}
                            className="translate-y-[3px]"
                          />
                          {section.config.lowCostPolicy && (
                            <input
                              type="number"
                              disabled={!canUpdate}
                              className={`w-40 h-7 px-2.5 text-xs border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all shadow-sm ${
                                !canUpdate ? "opacity-60 cursor-not-allowed bg-gray-100 dark:bg-gray-800" : ""
                              }`}
                              placeholder="Low Cost Policy Limit"
                              title="Low Cost Policy Limit (Max Loss)"
                              min="0"
                              max="100"
                              step="0.01"
                              defaultValue={Number(section.config.lowCostPolicyLimit) === 0 ? "" : (section.config.lowCostPolicyLimit || "")}
                              onBlur={(e) => {
                                if (!canUpdate) return;
                                const currentValStr = Number(section.config.lowCostPolicyLimit) === 0 ? "" : String(section.config.lowCostPolicyLimit || "");
                                if (e.target.value !== currentValStr) {
                                  handleUpdateLowCostPolicyLimit(section.config, e.target.value);
                                }
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.currentTarget.blur();
                                }
                              }}
                            />
                          )}
                        </div>

                        {section.routes.length > 0 && (
                          <span className="text-xs text-gray-400 dark:text-gray-500">
                            {section.routes.length} route{section.routes.length > 1 ? "s" : ""}
                          </span>
                        )}

                        {section.loading && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-primary dark:text-blue-400 font-medium animate-pulse ml-1">
                            <Loader2 size={11} className="animate-spin" />
                            <span>Updating…</span>
                          </span>
                        )}
                      </div>

                      {/* Upper Bar: Search Filters & Actions */}
                      <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                        {section.isOpen && (
                          <div className="flex items-center gap-1 mr-1 relative">
                            {section.searchExpanded ? (
                              <div className="flex items-center gap-1.5 transition-all w-full md:w-auto animate-fade-in pr-2">
                                <div className="w-20 relative">
                                  <FilterInput
                                    fieldKey="mcc"
                                    placeholder="MCC..."
                                    value={filters.mcc || ""}
                                    onChange={(k, val) => handleFilterChange(countryId, k, val)}
                                  />
                                </div>
                                <div className="w-20 relative">
                                  <FilterInput
                                    fieldKey="mnc"
                                    placeholder="MNC..."
                                    value={filters.mnc || ""}
                                    onChange={(k, val) => handleFilterChange(countryId, k, val)}
                                  />
                                </div>
                                <div className="w-28 relative sm:w-32">
                                  <FilterInput
                                    fieldKey="vendor"
                                    placeholder="Vendor..."
                                    value={filters.vendor || ""}
                                    onChange={(k, val) => handleFilterChange(countryId, k, val)}
                                  />
                                </div>
                                <div className="w-28 relative inline-filter-wrapper">
                                  <Select
                                    label=""
                                    value={filters.status || ""}
                                    onChange={(val) => handleFilterChange(countryId, "status", val)}
                                    options={statusOptions}
                                    placeholder="Status..."
                                    placement="bottom"
                                    clearable={true}
                                  />
                                </div>
                                <button
                                  onClick={(e) => {
                                    handleFilterChange(countryId, "mcc", "");
                                    handleFilterChange(countryId, "mnc", "");
                                    handleFilterChange(countryId, "vendor", "");
                                    handleFilterChange(countryId, "status", "");
                                    toggleSearchExpand(countryId, e);
                                  }}
                                  className="p-1.5 ml-1 text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700 rounded transition-colors"
                                >
                                  <X size={14} />
                                </button>
                              </div>
                            ) : (
                              <button
                                onClick={(e) => toggleSearchExpand(countryId, e)}
                                className="p-1.5 mr-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-md transition-colors"
                                title="Search routes"
                              >
                                <Search size={15} />
                              </button>
                            )}
                          </div>
                        )}

                        {canUpdate && section.isOpen && sectionHasChanges && (
                          <Button
                            type="button"
                            variant="primary"
                            size="xs"
                            onClick={() => saveGroupRows(countryId)}
                            disabled={section.saving || !canSaveInCountry}
                            leftIcon={section.saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                            className="!h-7 text-xs !py-0 !px-2.5 bg-primary text-white hover:opacity-90 shadow-sm transition-all font-medium"
                            title={
                              !canSaveInCountry
                                ? `Cannot save: ${countryValidationError}`
                                : "Save all modified routes and country configuration"
                            }
                          >
                            {section.saving ? "Saving…" : "Save Changes"}
                          </Button>
                        )}

                        {canUpdate && section.isOpen && (
                          <Button
                            type="button"
                            variant="primary"
                            size="xs"
                            onClick={() => addRow(countryId)}
                            leftIcon={<Plus size={13} />}
                            className="!h-7 text-xs !py-0 !px-2.5 bg-primary text-white hover:opacity-90 shadow-sm transition-all font-medium"
                          >
                            Add Route
                          </Button>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleSection(countryId)}
                          className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
                        >
                          {section.isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                        </button>
                      </div>
                    </div>

                    {/* Section body */}
                    {section.isOpen && (
                      <div className="rounded-b-lg min-w-0 w-full overflow-hidden">

                        {/* IN-TABLE ERROR BANNER */}
                        {sectionError && (
                          <div className="mx-4 mt-3 mb-2 p-3 rounded-md bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/60 flex items-center justify-between text-xs text-red-700 dark:text-red-300 shadow-sm">
                            <div className="flex items-center gap-2">
                              <AlertCircle size={16} className="text-red-500 shrink-0" />
                              <span className="font-semibold">{sectionError}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setSectionErrors((prev) => ({ ...prev, [countryId]: "" }))}
                              className="text-red-400 hover:text-red-600 p-0.5 rounded transition-colors"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        )}

                        <div className="w-full overflow-x-auto custom-scrollbar">
                          <table className="min-w-full text-left text-sm whitespace-nowrap border-separate border-spacing-0">
                            <thead className="bg-gray-50 dark:bg-gray-900 text-text-secondary dark:text-gray-400 shadow-sm border-b border-gray-200 dark:border-gray-700">
                              <tr>
                                <th className="px-2.5 py-1.5 text-xs font-medium uppercase tracking-wider text-left border-b border-r border-gray-200 dark:border-gray-700 w-10">#</th>
                                <th className="px-2.5 py-1.5 font-bold text-left border-b border-r dark:border-gray-600 w-16">MCC</th>
                                <th className="px-2.5 py-1.5 font-bold text-left border-b border-r dark:border-gray-600 min-w-[170px] w-52">MNC</th>
                                <th className="px-2.5 py-1.5 font-bold text-left border-b border-r dark:border-gray-600 w-44">Terminating Vendor</th>
                                <th className="px-2 py-1.5 font-bold text-left border-b border-r dark:border-gray-600 w-20">
                                  {isPercentage ? "Traffic %" : "Priority"}
                                </th>
                                {isVolume && (
                                  <th className="px-2 py-1.5 font-bold text-left border-b border-r dark:border-gray-600 w-36">
                                    Volume (Segs)
                                  </th>
                                )}
                                <th className="px-2.5 py-1.5 font-bold text-left border-b border-r dark:border-gray-600 w-28">
                                  Customer Rate
                                </th>
                                <th className="px-2.5 py-1.5 font-bold text-left border-b border-r dark:border-gray-600 w-28">
                                  Vendor Rate
                                </th>
                                <th className="px-2 py-1.5 font-bold text-left border-b border-r dark:border-gray-600 w-20">
                                  Margin
                                </th>
                                <th className="px-2 py-1.5 font-bold text-left border-b border-r dark:border-gray-600 w-16">
                                  Margin %
                                </th>
                                <th className="px-2 py-1.5 font-bold text-left border-b dark:border-gray-600 w-20">Status</th>
                                {(canUpdate || canDelete) && (
                                  <th className="px-2 py-1.5 font-bold text-center border-b border-l dark:border-gray-600 w-16 sticky right-0 z-20 bg-gray-50 dark:bg-gray-900 shadow-[-3px_0_6px_-2px_rgba(0,0,0,0.12)]">Action</th>
                                )}
                              </tr>
                            </thead>
                            <tbody>
                              {section.loading && mccMncGroups.length === 0 && (
                                <tr>
                                  <td colSpan={(canUpdate || canDelete) ? (isVolume ? 12 : 11) : (isVolume ? 11 : 10)} className="px-4 py-6 text-center text-gray-400 bg-white dark:bg-gray-900">
                                    <LoadingSpinner size="xs" text="Loading routes..." className="py-0" />
                                  </td>
                                </tr>
                              )}

                              {/* Grouped Rendering by MCC / MNC */}
                              {mccMncGroups.map(([groupKey, groupData], groupIdx) => {
                                  const [_mccVal, mncVal] = groupKey.split("-");

                                  const operatorName = brandMap[mncVal] || "";

                                  const rowBgClass = groupIdx % 2 === 0
                                    ? "bg-white dark:bg-gray-900"
                                    : "bg-gray-50/70 dark:bg-gray-800/40";

                                  const formattedGroupHeaderLabel = formatGroupKeyLabel(groupKey);

                                  
                                  // Validate this specific group
                                  let groupValidationError: string | null = null;
                                  const activeGroupItems = groupData.items.filter(item => {
                                    const r = "isNew" in item ? item.row : item;
                                    return r.status !== "INACTIVE";
                                  });

                                  if (isPercentage) {
                                    if (activeGroupItems.some(item => {
                                      const r = "isNew" in item ? item.row : item;
                                      return r.trafficPercentage == null || String(r.trafficPercentage).trim() === "" || isNaN(Number(r.trafficPercentage)) || Number(r.trafficPercentage) < 0 || Number(r.trafficPercentage) > 100;
                                    })) {
                                      groupValidationError = "All active routes in this group must have traffic percentage specified (0% to 100%).";
                                    } else if (groupData.total !== 100) {
                                      groupValidationError = `Group traffic percentage must equal 100% (currently ${groupData.total}%).`;
                                    }
                                  } else {
                                    const seenP = new Set<number>();
                                    for (const item of activeGroupItems) {
                                      const r = "isNew" in item ? item.row : item;
                                      const p = r.priority != null && String(r.priority).trim() !== "" ? Number(r.priority) : 0;
                                      if (!p || p <= 0) {
                                        groupValidationError = "All active routes in this group must have priority specified.";
                                        break;
                                      }
                                      if (seenP.has(p)) {
                                        groupValidationError = `Priority ${p} is duplicated in this group. Priorities must be unique.`;
                                        break;
                                      }
                                      seenP.add(p);
                                      if (isVolume) {
                                        const vol = r.trafficVolume != null && String(r.trafficVolume).trim() !== "" ? Number(r.trafficVolume) : 0;
                                        if (!vol || vol < 1 || !Number.isInteger(vol)) {
                                          groupValidationError = "All active routes in this group must have a Traffic Volume of at least 1 segment.";
                                          break;
                                        }
                                      }
                                    }
                                  }

                                  const groupIsValid = !groupValidationError;
                                  const fullGroupKey = `${countryId}-${groupKey}`;
                                  const isCollapsed = collapsedGroups.has(fullGroupKey);

                                  return (
                                    <React.Fragment key={groupKey}>
                                      <tr 
                                        className="bg-gray-100/90 dark:bg-gray-800/90 border-t border-b border-gray-200 dark:border-gray-700 cursor-pointer hover:bg-gray-200/50 dark:hover:bg-gray-700/50 transition-colors"
                                        onClick={() => toggleGroupCollapse(countryId, groupKey)}
                                      >
                                        <td colSpan={isVolume ? 11 : 10} className="px-3 py-1.5 text-xs font-semibold">
                                          <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-2">
                                              {isCollapsed ? (
                                                <ChevronRight size={14} strokeWidth={2.5} className="text-gray-700 dark:text-gray-300" />
                                              ) : (
                                                <ChevronDown size={14} strokeWidth={2.5} className="text-gray-700 dark:text-gray-300" />
                                              )}
                                              <span className="text-gray-700 dark:text-gray-200">
                                                <strong>{formattedGroupHeaderLabel}</strong>
                                                {operatorName && (
                                                  <span className="ml-1.5 text-gray-500 font-normal">({operatorName})</span>
                                                )}
                                                <span className="ml-2 text-[11px] font-normal text-gray-400">
                                                  ({groupData.items.length})
                                                </span>
                                              </span>
                                            </div>

                                            <div className="flex items-center justify-end gap-3">
                                              {isPercentage ? (
                                                <span
                                                  className={`inline-flex items-center gap-1 text-[11px] px-2.5 py-0.5 rounded-full border font-bold ${groupData.total === 100
                                                    ? "bg-green-50 border-green-200 text-green-700 dark:bg-green-900/30 dark:border-green-700 dark:text-green-400"
                                                    : groupData.total > 100
                                                      ? "bg-red-50 border-red-300 text-red-700 dark:bg-red-900/40 dark:border-red-700 dark:text-red-300"
                                                      : "bg-amber-50 border-amber-300 text-amber-700 dark:bg-amber-900/30 dark:border-amber-700 dark:text-amber-300"
                                                    }`}
                                                >
                                                  {groupData.total === 100 ? (
                                                    <CheckCircle2 size={12} />
                                                  ) : (
                                                    <AlertCircle size={12} />
                                                  )}
                                                  {groupData.total === 100
                                                    ? "100% (Valid)"
                                                    : groupData.total < 100
                                                      ? `${groupData.total}% allocated (${100 - groupData.total}% remaining)`
                                                      : `${groupData.total}% allocated (Exceeds by ${groupData.total - 100}%)`}
                                                </span>
                                              ) : (
                                                <span
                                                  className={`inline-flex items-center gap-1 text-[11px] px-2.5 py-0.5 rounded-full border font-bold ${groupIsValid
                                                    ? "bg-green-50 border-green-200 text-green-700 dark:bg-green-900/30 dark:border-green-700 dark:text-green-400"
                                                    : "bg-amber-50 border-amber-300 text-amber-700 dark:bg-amber-900/30 dark:border-amber-700 dark:text-amber-300"
                                                    }`}
                                                >
                                                  {groupIsValid ? (
                                                    <>
                                                      <CheckCircle2 size={12} />
                                                      <span>{isVolume ? "Volume & Priorities Valid" : "Priorities Valid"}</span>
                                                    </>
                                                  ) : (
                                                    <>
                                                      <AlertCircle size={12} />
                                                      <span>{isVolume ? "Invalid Priority / Volume" : "Missing / Duplicate Priorities"}</span>
                                                    </>
                                                  )}
                                                </span>
                                              )}
                                            </div>
                                          </div>
                                        </td>
                                        {(canUpdate || canDelete) && (
                                          <td 
                                            className="px-2 py-1.5 border-l dark:border-gray-700 text-center align-middle sticky right-0 z-10 bg-gray-100 dark:bg-gray-800 shadow-[-3px_0_6px_-2px_rgba(0,0,0,0.12)] w-16"
                                            onClick={(e) => e.stopPropagation()}
                                          />
                                        )}
                                      </tr>

                                      {!isCollapsed && groupData.items.map((item, i) => {
                                        if ("isNew" in item) {
                                          const row = item.row;
                                          const rowMncOptions = mncOptions.map(opt => {
                                            const cleanVal = opt.value.includes("(") ? opt.value.split("(")[0].trim() : opt.value;
                                            const opName = brandMap[cleanVal];
                                            const label = opName ? `${cleanVal} (${opName})` : (opt.label || cleanVal);
                                            return {
                                              ...opt,
                                              label,
                                              value: cleanVal,
                                              displayLabel: label,
                                            };
                                          });

                                          const rowVendorOptions = vendorOptions.filter((opt) => {
                                            if (String(opt.value) === String(row.terminatingVendor)) return true;
                                            if (row.MCC && row.MNC) {
                                              const key = normalizeKey(row.MCC, row.MNC);
                                              if (usedVendors.get(key)?.has(String(opt.value))) return false;
                                            }
                                            return true;
                                          });

                                          const isValidCustomerRateBase = row.customerRateBase && !["N/A", "Error"].includes(row.customerRateBase);
                                          const isValidVendorRateBase = row.vendorRateBase && !["N/A", "Error"].includes(row.vendorRateBase);
                                          const rowMargin = (isValidCustomerRateBase && isValidVendorRateBase)
                                            ? parseFloat(row.customerRateBase!) - parseFloat(row.vendorRateBase!)
                                            : null;
                                          const rowMarginPct = (rowMargin !== null && parseFloat(row.customerRateBase!) !== 0)
                                            ? (rowMargin / parseFloat(row.customerRateBase!)) * 100
                                            : null;

                                          return (
                                            <tr
                                              key={row._id}
                                              className="relative focus-within:z-20 bg-blue-50/70 dark:bg-blue-900/10 border-l-[3px] border-l-blue-400"
                                            >
                                              <td className="px-2.5 py-1 border-b border-r dark:border-gray-700 text-blue-500 text-xs font-bold w-10 text-center">
                                                NEW
                                              </td>
                                              <td className="px-2 py-1 border-b border-r dark:border-gray-700 w-16 min-w-[70px] overflow-visible">
                                                <div className="inline-table-field">
                                                  <Select
                                                    label=""
                                                    value={row.MCC}
                                                    onChange={(val) => updateRow(countryId, row._id, "MCC", val)}
                                                    options={mccOptions}
                                                    placeholder="MCC"
                                                    placement="bottom"
                                                    clearable={false}
                                                  />
                                                </div>
                                              </td>
                                              <td className="px-2 py-1 border-b border-r dark:border-gray-700 min-w-[170px] w-52 overflow-visible">
                                                <div className="inline-table-field">
                                                  <Select
                                                    label=""
                                                    value={row.MNC}
                                                    onChange={(val) => updateRow(countryId, row._id, "MNC", val)}
                                                    options={rowMncOptions}
                                                    placeholder="MNC"
                                                    placement="bottom"
                                                    clearable={false}
                                                    menuWidth={280}
                                                  />
                                                </div>
                                              </td>
                                              <td className="px-2 py-1 border-b border-r dark:border-gray-700 min-w-[140px] w-44 overflow-visible">
                                                <div className="inline-table-field">
                                                  <Select
                                                    label=""
                                                    value={row.terminatingVendor}
                                                    onChange={(val) => updateRow(countryId, row._id, "terminatingVendor", val)}
                                                    options={rowVendorOptions}
                                                    placeholder="Select vendor…"
                                                    placement="bottom"
                                                    clearable={false}
                                                  />
                                                </div>
                                              </td>
                                              <td className="px-2 py-1 border-b border-r dark:border-gray-700 w-28">
                                                <div className="inline-table-field">
                                                  <Input
                                                    label=""
                                                    type="number"
                                                    value={isPercentage ? (row.trafficPercentage != null ? String(row.trafficPercentage) : "") : (row.priority != null ? String(row.priority) : "")}
                                                    onChange={(e) =>
                                                      updateRow(countryId, row._id, isPercentage ? "trafficPercentage" : "priority", e.target.value)
                                                    }
                                                    placeholder={isPercentage ? "0–100" : "Priority"}
                                                    isClearable={false}
                                                  />
                                                </div>
                                              </td>
                                              {isVolume && (
                                                <td className="px-2 py-1 border-b border-r dark:border-gray-700 w-36">
                                                  <div className="inline-table-field">
                                                    <Input
                                                      label=""
                                                      type="number"
                                                      min={1}
                                                      value={row.trafficVolume != null ? String(row.trafficVolume) : ""}
                                                      onChange={(e) =>
                                                        updateRow(countryId, row._id, "trafficVolume", e.target.value)
                                                      }
                                                      placeholder="Segments"
                                                      isClearable={false}
                                                    />
                                                  </div>
                                                </td>
                                              )}
                                              <td className="px-2.5 py-1 border-b border-r dark:border-gray-700 text-xs text-gray-500 font-mono w-28">
                                                {row.allCustomerRates && row.allCustomerRates.length > 1 ? (
                                                  <RatesHoverDropdown
                                                    title="All Customer Rates"
                                                    rates={row.allCustomerRates}
                                                    currencyCode={row.customerCurrencyCode}
                                                    baseCurrencyCode={row.baseCurrencyCode}
                                                    allMargins={(row as any).allMargins}
                                                    selectedMnc={selectedMncByRoute[row._id]}
                                                    onSelectMnc={(mnc) =>
                                                      setSelectedMncByRoute((prev) => {
                                                        const next = { ...prev };
                                                        if (mnc) next[row._id] = mnc;
                                                        else delete next[row._id];
                                                        return next;
                                                      })
                                                    }
                                                  />
                                                ) : row.customerRate ? (
                                                  row.customerRate === "N/A" || row.customerRate === "Error" ? (
                                                    <span className="text-red-400">{row.customerRate}</span>
                                                  ) : (
                                                    <span>{row.customerRate} {row.customerCurrencyCode || ''}</span>
                                                  )
                                                ) : (
                                                  "—"
                                                )}
                                              </td>
                                              <td className="px-2.5 py-1 border-b border-r dark:border-gray-700 text-xs text-gray-500 font-mono w-28">
                                                {row.allVendorRates && row.allVendorRates.length > 1 ? (
                                                  <RatesHoverDropdown
                                                    title="All Network Rates"
                                                    rates={row.allVendorRates}
                                                    currencyCode={row.vendorCurrencyCode}
                                                    baseCurrencyCode={row.baseCurrencyCode}
                                                    allMargins={(row as any).allMargins}
                                                    selectedMnc={selectedMncByRoute[row._id]}
                                                    onSelectMnc={(mnc) =>
                                                      setSelectedMncByRoute((prev) => {
                                                        const next = { ...prev };
                                                        if (mnc) next[row._id] = mnc;
                                                        else delete next[row._id];
                                                        return next;
                                                      })
                                                    }
                                                  />
                                                ) : row.vendorRate ? (
                                                  row.vendorRate === "N/A" || row.vendorRate === "Error" ? (
                                                    <span className="text-red-400">{row.vendorRate}</span>
                                                  ) : (
                                                    <span>{row.vendorRate} {row.vendorCurrencyCode || ''}</span>
                                                  )
                                                ) : (
                                                  "—"
                                                )}
                                              </td>
                                              {(() => {
                                                const hasMultipleRates = Boolean(
                                                  (row.allVendorRates && row.allVendorRates.length > 1) ||
                                                  (row.allCustomerRates && row.allCustomerRates.length > 1)
                                                );
                                                const rowSelectedMnc = selectedMncByRoute[row._id];
                                                const mncMarginInfo = hasMultipleRates && rowSelectedMnc ? getMncMarginInfo(row, rowSelectedMnc) : null;
                                                const effectiveMargin = mncMarginInfo ? mncMarginInfo.margin : hasMultipleRates ? null : rowMargin;
                                                const effectiveMarginPct = mncMarginInfo ? mncMarginInfo.marginPercentage : hasMultipleRates ? null : rowMarginPct;

                                                return (
                                                  <>
                                                    <td
                                                      className={`px-2 py-1 border-b border-r dark:border-gray-700 font-mono text-xs whitespace-nowrap text-center w-20 ${
                                                        effectiveMargin !== null && effectiveMargin !== undefined
                                                          ? effectiveMargin < 0
                                                            ? 'text-red-500 font-medium'
                                                            : effectiveMargin > 0
                                                            ? 'text-green-600 font-medium'
                                                            : 'text-gray-900 dark:text-white font-medium'
                                                          : 'text-gray-400'
                                                      }`}
                                                    >
                                                      {effectiveMargin !== null && effectiveMargin !== undefined ? (
                                                        <span>
                                                          {effectiveMargin > 0 ? "+" : ""}
                                                          {Number(effectiveMargin).toFixed(6)} {row.baseCurrencyCode || ''}
                                                        </span>
                                                      ) : (
                                                        "—"
                                                      )}
                                                    </td>
                                                    <td className={`px-2 py-1 border-b border-r dark:border-gray-700 font-mono text-xs text-center w-16 ${
                                                      effectiveMarginPct !== null && effectiveMarginPct !== undefined
                                                        ? effectiveMarginPct < 0
                                                          ? 'text-red-500 font-medium'
                                                          : effectiveMarginPct > 0
                                                          ? 'text-green-600 font-medium'
                                                          : 'text-gray-900 dark:text-white font-medium'
                                                        : 'text-gray-400'
                                                    }`}>
                                                      {effectiveMarginPct !== null && effectiveMarginPct !== undefined ? (
                                                        <span>{Number(effectiveMarginPct).toFixed(2)}%</span>
                                                      ) : (
                                                        "—"
                                                      )}
                                                    </td>
                                                  </>
                                                );
                                              })()}
                                              <td className="px-2 py-1 border-b dark:border-gray-700 overflow-visible w-20">
                                                <div className="inline-table-field min-w-[80px]">
                                                  <Select
                                                    label=""
                                                    value={row.status}
                                                    onChange={(val) => updateRow(countryId, row._id, "status", val)}
                                                    options={statusOptions}
                                                    placement="bottom"
                                                    clearable={false}
                                                  />
                                                </div>
                                              </td>
                                              {canUpdate && (
                                                <td className="px-2 py-1 border-b border-l dark:border-gray-700 text-center w-16 sticky right-0 z-10 bg-blue-50/95 dark:bg-gray-800 shadow-[-3px_0_6px_-2px_rgba(0,0,0,0.12)]">
                                                  <button
                                                    onClick={() => removeRow(countryId, row._id)}
                                                    className="p-1 text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded transition-all"
                                                    title="Remove Route"
                                                  >
                                                    <Trash2 size={14} />
                                                  </button>
                                                </td>
                                              )}
                                            </tr>
                                          );
                                        }

                                        const route = item as CustomRouteData;
                                        const vendorMatch = vendorOptions.find((v) => String(v.value) === String(route.terminatingVendor));
                                        const vendorName = vendorMatch?.label || (route as any).terminatingVendorProfileName || route.terminatingVendor || "-";
                                        const isLocallyModified = (route as any).isModified;

                                        const rawMnc = route.MNC ? String(route.MNC) : "";
                                        const cleanMnc = rawMnc.includes("(") ? rawMnc.split("(")[0].trim() : rawMnc.trim();
                                        const networkName = brandMap[cleanMnc] || brandMap[rawMnc] || (route as any).network || "";
                                        const mncDisplay = cleanMnc
                                          ? networkName
                                            ? `${cleanMnc} (${networkName})`
                                            : rawMnc
                                          : "-";

                                        return (
                                          <tr
                                            key={route.id}
                                            onContextMenu={(e) => handleRouteContextMenu(e, route, countryId, section.config.routingType as "PRIORITY" | "PERCENTAGE" | "VOLUME")}
                                            className={`relative focus-within:z-20 transition-colors cursor-context-menu ${isLocallyModified
                                              ? "bg-amber-50/60 dark:bg-amber-900/10 border-l-[3px] border-l-amber-500 hover:bg-amber-100/50"
                                              : `${rowBgClass} hover:bg-blue-50/40 dark:hover:bg-primary/5`
                                              }`}
                                          >
                                            <td className="px-2.5 py-1.5 border-b border-r dark:border-gray-700 text-gray-400 text-xs bg-gray-50/30 dark:bg-gray-800/10 w-10 text-center">{i + 1}</td>
                                            <td className="px-2.5 py-1.5 border-r border-b dark:border-gray-700 text-gray-800 dark:text-gray-200 font-medium whitespace-nowrap w-16 text-center">
                                              {route.MCC || "-"}
                                            </td>
                                            <td className="px-2.5 py-1.5 border-r border-b dark:border-gray-700 text-gray-800 dark:text-gray-200 font-medium whitespace-nowrap min-w-[170px] w-52 max-w-[220px] truncate" title={mncDisplay}>
                                              {mncDisplay}
                                            </td>
                                            <td className="px-2.5 py-1.5 border-r border-b dark:border-gray-700 text-gray-800 dark:text-gray-200 font-medium whitespace-nowrap w-44 truncate" title={vendorName}>
                                              {vendorName}
                                            </td>
                                            <td className="px-2 py-1.5 border-r border-b dark:border-gray-700 text-gray-800 dark:text-gray-200 font-medium whitespace-nowrap w-28">
                                              {canUpdate ? (
                                                <div className="inline-table-field">
                                                  <Input
                                                    label=""
                                                    type="number"
                                                    value={isPercentage ? (route.trafficPercentage != null ? String(route.trafficPercentage) : "") : (route.priority != null ? String(route.priority) : "")}
                                                    onChange={(e) => updateExistingRoute(countryId, route.id!, isPercentage ? "trafficPercentage" : "priority", e.target.value)}
                                                    placeholder={isPercentage ? "0–100" : "Priority"}
                                                    isClearable={false}
                                                  />
                                                </div>
                                              ) : (
                                                <div className="flex items-center justify-between w-full">
                                                  <span>{isPercentage ? `${route.trafficPercentage ?? "-"}%` : (route.priority ?? "-")}</span>
                                                </div>
                                              )}
                                            </td>
                                            {isVolume && (
                                              <td className="px-2 py-1.5 border-r border-b dark:border-gray-700 text-gray-800 dark:text-gray-200 font-medium whitespace-nowrap w-36">
                                                <div className="flex flex-col gap-0.5">
                                                  {canUpdate ? (
                                                    <div className="inline-table-field">
                                                      <Input
                                                        label=""
                                                        type="number"
                                                        min={1}
                                                        value={route.trafficVolume != null ? String(route.trafficVolume) : ""}
                                                        onChange={(e) => updateExistingRoute(countryId, route.id!, "trafficVolume", e.target.value)}
                                                        placeholder="Segments"
                                                        isClearable={false}
                                                      />
                                                    </div>
                                                  ) : (
                                                    <span>{route.trafficVolume ?? "-"}</span>
                                                  )}
                                                  <span className="text-[10px] font-mono text-gray-500 dark:text-gray-400">
                                                    Used: {route.volumeUsed ?? 0} / {route.trafficVolume ?? "-"}
                                                  </span>
                                                </div>
                                              </td>
                                            )}
                                            <td className="px-2.5 py-1.5 border-b border-r dark:border-gray-700 font-mono text-xs text-gray-600 dark:text-gray-300 whitespace-nowrap w-28">
                                              {((route as any).allCustomerRates && (route as any).allCustomerRates.length > 1) ? (
                                                <RatesHoverDropdown
                                                  title="All Customer Rates"
                                                  rates={(route as any).allCustomerRates}
                                                  currencyCode={(route as any).clientCurrencyCode}
                                                  baseCurrencyCode={(route as any).baseCurrencyCode}
                                                  allMargins={(route as any).allMargins}
                                                  selectedMnc={selectedMncByRoute[route.id!]}
                                                  onSelectMnc={(mnc) =>
                                                    setSelectedMncByRoute((prev) => {
                                                      const next = { ...prev };
                                                      if (mnc) next[route.id!] = mnc;
                                                      else delete next[route.id!];
                                                      return next;
                                                    })
                                                  }
                                                />
                                              ) : (
                                                (route as any).customerRate ? `${(route as any).customerRate} ${(route as any).clientCurrencyCode || ''}` : "—"
                                              )}
                                            </td>
                                            <td className="px-2.5 py-1.5 border-b border-r dark:border-gray-700 font-mono text-xs text-gray-600 dark:text-gray-300 whitespace-nowrap w-28">
                                              {((route as any).allVendorRates && (route as any).allVendorRates.length > 1) ? (
                                                <RatesHoverDropdown
                                                  title="All Network Rates"
                                                  rates={(route as any).allVendorRates}
                                                  currencyCode={(route as any).vendorCurrencyCode}
                                                  baseCurrencyCode={(route as any).baseCurrencyCode}
                                                  allMargins={(route as any).allMargins}
                                                  selectedMnc={selectedMncByRoute[route.id!]}
                                                  onSelectMnc={(mnc) =>
                                                    setSelectedMncByRoute((prev) => {
                                                      const next = { ...prev };
                                                      if (mnc) next[route.id!] = mnc;
                                                      else delete next[route.id!];
                                                      return next;
                                                    })
                                                  }
                                                />
                                              ) : (
                                                (route as any).vendorRate ? `${(route as any).vendorRate} ${(route as any).vendorCurrencyCode || ''}` : "—"
                                              )}
                                            </td>
                                            {(() => {
                                              const hasMultipleRates = Boolean(
                                                ((route as any).allVendorRates && (route as any).allVendorRates.length > 1) ||
                                                ((route as any).allCustomerRates && (route as any).allCustomerRates.length > 1)
                                              );
                                              const routeSelectedMnc = selectedMncByRoute[route.id!] || null;
                                              const mncMarginInfo = hasMultipleRates && routeSelectedMnc ? getMncMarginInfo(route, routeSelectedMnc) : null;
                                              const displayMargin = mncMarginInfo ? mncMarginInfo.margin : hasMultipleRates ? null : (route as any).margin;
                                              const displayMarginPct = mncMarginInfo ? mncMarginInfo.marginPercentage : hasMultipleRates ? null : (route as any).marginPercentage;

                                              return (
                                                <>
                                                  <td
                                                    className={`px-2 py-1.5 border-b border-r dark:border-gray-700 font-mono text-xs whitespace-nowrap w-20 text-center ${
                                                      displayMargin !== null && displayMargin !== undefined
                                                        ? displayMargin < 0
                                                          ? "text-red-500 font-medium"
                                                          : displayMargin > 0
                                                          ? "text-green-600 font-medium"
                                                          : "text-gray-900 dark:text-white font-medium"
                                                        : "text-gray-400"
                                                    }`}
                                                  >
                                                    {displayMargin !== null && displayMargin !== undefined ? (
                                                      <span>
                                                        {displayMargin > 0 ? "+" : ""}
                                                        {Number(displayMargin).toFixed(6)} {(route as any).baseCurrencyCode || ""}
                                                      </span>
                                                    ) : (
                                                      "—"
                                                    )}
                                                  </td>
                                                  <td
                                                    className={`px-2 py-1.5 border-b border-r dark:border-gray-700 font-mono text-xs whitespace-nowrap w-16 text-center ${
                                                      displayMarginPct !== null && displayMarginPct !== undefined
                                                        ? displayMarginPct < 0
                                                          ? "text-red-500 font-medium"
                                                          : displayMarginPct > 0
                                                          ? "text-green-600 font-medium"
                                                          : "text-gray-900 dark:text-white font-medium"
                                                        : "text-gray-400"
                                                    }`}
                                                  >
                                                    {displayMarginPct !== null && displayMarginPct !== undefined ? (
                                                      <span>{Number(displayMarginPct).toFixed(2)}%</span>
                                                    ) : (
                                                      "—"
                                                    )}
                                                  </td>
                                                </>
                                              );
                                            })()}
                                            <td className="px-2 py-1.5 border-b dark:border-gray-700 whitespace-nowrap w-20">
                                              <StatusBadge status={route.status} />
                                            </td>
                                            {(canUpdate || canDelete) && (
                                              <td className={`px-2 py-1.5 border-b border-l dark:border-gray-700 text-center whitespace-nowrap w-16 sticky right-0 z-10 shadow-[-3px_0_6px_-2px_rgba(0,0,0,0.12)] ${
                                                isLocallyModified 
                                                  ? "bg-amber-50 dark:bg-gray-800" 
                                                  : rowBgClass.includes("dark:bg-gray-900") 
                                                    ? "bg-white dark:bg-gray-900" 
                                                    : "bg-gray-50/90 dark:bg-gray-800"
                                              }`}>
                                                {canDelete && (
                                                  <button
                                                    type="button"
                                                    onClick={() => {
                                                      const displayName = route.name || (route as any).terminatingVendorProfileName || vendorName || `Route #${route.id}`;
                                                      setDeleteRouteData({
                                                        id: route.id!,
                                                        name: displayName,
                                                        countryId: countryId,
                                                      });
                                                    }}
                                                    className="p-1 text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded transition-all"
                                                    title="Delete Route"
                                                  >
                                                    <Trash2 size={14} />
                                                  </button>
                                                )}
                                              </td>
                                            )}
                                          </tr>
                                        );
                                      })}
                                    </React.Fragment>
                                  );
                                })}

                              {!section.loading && mccMncGroups.length === 0 && (
                                <tr>
                                  <td colSpan={(canUpdate || canDelete) ? (isVolume ? 12 : 11) : (isVolume ? 11 : 10)} className="px-4 py-5 text-center text-gray-400 dark:text-gray-500 text-xs">
                                    No routes match your search filters.{canUpdate && " Click \"Add Route\" to create one."}
                                  </td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>


        <ContextMenu
          position={contextMenuPos}
          items={routeMenuItems}
          onClose={() => { setContextMenuPos(null); setSelectedRoute(null); }}
        />
      </Modal>

      {/* EDIT PRIORITY / VOLUME ROUTE MODAL */}
      <CustomRouteModal
        isOpen={isEditPriorityModalOpen}
        onClose={() => {
          setIsEditPriorityModalOpen(false);
          setEditingRouteData(null);
          setIsRouteViewMode(false);
        }}
        onSuccess={() => {
          if (selectedRouteCountryId) fetchSectionRoutes(selectedRouteCountryId);
        }}
        moduleName={moduleName}
        editingRoute={editingRouteData}
        lockedName={routeGroup || undefined}
        isViewMode={isRouteViewMode}
        routingType={selectedRoutingType}
      />

      {/* EDIT PERCENTAGE ROUTE MODAL */}
      <CustomRoutePercentModal
        isOpen={isEditPercentModalOpen}
        onClose={() => {
          setIsEditPercentModalOpen(false);
          setEditingRouteData(null);
          setIsRouteViewMode(false);
        }}
        onSuccess={() => {
          if (selectedRouteCountryId) fetchSectionRoutes(selectedRouteCountryId);
        }}
        moduleName={moduleName}
        editingRoute={editingRouteData}
        lockedName={routeGroup || undefined}
        otherRoutesTotal={getOtherRoutesTotal(selectedRouteCountryId, editingRouteData?.id, editingRouteData?.MCC, editingRouteData?.MNC)}
        onSaveLocal={handleLocalRouteSave}
        isViewMode={isRouteViewMode}
      />

      {/* DYNAMIC DELETE ROUTE MODAL */}
      <DeleteModal
        isOpen={!!deleteRouteData}
        onClose={() => {
          setDeleteRouteData(null);
          setSelectedRoute(null);
        }}
        onConfirm={handleDeleteRoute}
        title="Delete Route"
        message={`Are you sure you want to delete route "${deleteRouteData?.name || "this route"}"? This action cannot be undone.`}
      />

      {/* DYNAMIC DELETE COUNTRY CONFIG MODAL */}
      <DeleteModal
        isOpen={!!deleteConfigData}
        onClose={() => setDeleteConfigData(null)}
        onConfirm={handleDeleteConfig}
        title="Remove Country"
        message={`Are you sure you want to remove routing configuration for "${deleteConfigData?.countryName || "this country"}"? Its routes will no longer be active.`}
      />

      <style dangerouslySetInnerHTML={{
        __html: `
        .inline-table-field label, .inline-filter-wrapper label { display: none !important; }
        .inline-table-field > div, .inline-filter-wrapper > div { margin-bottom: 0 !important; }
        .inline-table-field input, .inline-filter-wrapper input,
        .inline-table-field select, .inline-filter-wrapper select {
          min-height: 26px !important; height: 26px !important; padding-top: 1px !important;
          padding-bottom: 1px !important; padding-left: 6px !important; padding-right: 6px !important;
          font-size: 11px !important; border-radius: 4px !important;
        }
        .inline-table-field div[class*="h-[34px]"],
        .inline-filter-wrapper div[class*="h-[34px]"] {
          min-height: 26px !important; height: 26px !important;
          border-radius: 4px !important;
        }
        .inline-table-field div[class*="h-[34px]"] input,
        .inline-filter-wrapper div[class*="h-[34px]"] input {
          font-size: 11px !important; padding-left: 6px !important; padding-right: 22px !important;
          height: 100% !important; min-height: unset !important;
        }
        .inline-table-field div[class*="h-[34px]"] button,
        .inline-filter-wrapper div[class*="h-[34px]"] button {
          height: 100% !important; min-height: unset !important;
        }
        .config-filter-wrapper label { display: none !important; }
        .config-filter-wrapper > div { margin-bottom: 0 !important; }
        .custom-grid-scroll::-webkit-scrollbar { height: 8px; width: 8px; }
        .custom-grid-scroll::-webkit-scrollbar-track { background: #f1f1f1; border-radius: 10px; }
        .dark .custom-grid-scroll::-webkit-scrollbar-track { background: #1f2937; }
        .custom-grid-scroll::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 10px; }
        .custom-grid-scroll::-webkit-scrollbar-thumb:hover { background: #94a3b8; }
        
        /* Search Transition Classes */
        .animate-fade-in {
          animation: fadeIn 0.2s ease-in-out;
        }
        @keyframes fadeIn {
          from { opacity: 0; transform: translateX(10px); }
          to { opacity: 1; transform: translateX(0); }
        }
      `}} />
    </>
  );
};

export default SubRouteTableModal;