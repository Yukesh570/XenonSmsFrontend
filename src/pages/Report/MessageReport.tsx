import React, { useState, useEffect, useRef, useMemo } from "react";
import { Home, Eye, Route } from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";
import { toast } from "react-toastify";

// --- API ---
import {
  getMessageLogsApi,
  type MessageLogData,
} from "../../api/reportApi/messageReportApi";
import {
  getCustomRoutesApi,
} from "../../api/routeManagerApi/customRouteApi";
import { CountryFlag } from "../../components/ui/CountryFlag";

// --- Dropdown APIs ---
import { getClientsApi } from "../../api/clientApi/clientApi";
import { getVendorsApi } from "../../api/connectivityApi/vendorApi";
import { getSmppApi } from "../../api/connectivityApi/smppApi";
import { getCountriesApi } from "../../api/settingApi/countryApi/countryApi";

// --- Components & Modals ---
import Input from "../../components/ui/Input";
import Select from "../../components/ui/Select";
import DatePicker, { parseDateValue, type DatePickerMode } from "../../components/ui/DatePicker";
import DataTable from "../../components/ui/DataTable";
import FilterCard from "../../components/ui/FilterCard";
import AdvancedFilter, {
  type FilterColumn,
} from "../../components/ui/AdvancedFilter";
import {
  formatDateTime,
  getPresetDateRange,
  formatLocalDate,
  formatLocalDateTime,
} from "../../helper/dateFormatter";
import ContextMenu, { type ContextMenuItem } from "../../components/ui/ContextMenu";
import { MessageReportModal } from "../../components/modals/Report/MessageReportModal";
import { SubRouteTableModal } from "../../components/modals/RouteManager/CustomRoute/SubRouteTableModal";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { usePagePermissions } from "../../hooks/usePagePermissions";

import { getDoubleTapProps } from "../../utils/doubleTap";
interface Option {
  label: string;
  value: string;
  icon?: React.ReactNode;
}

type FilterColumnType =
  | "number"
  | "boolean"
  | "date"
  | "date_gt_lt"
  | "text"
  | "number_range"
  | "number_gt_lt";

interface ColumnConfig extends Omit<FilterColumn, "type" | "key" | "label"> {
  key: string;
  label: string;
  render?: (data: any) => React.ReactNode;
  options?: Option[];
  filterKey?: string;
  isSearchable?: boolean;
  isSearchOnly?: boolean;
  tableLabel?: string;
  type: FilterColumnType;
}

const statusOptions: Option[] = [
  { label: "Pending", value: "PENDING" },
  { label: "Queued", value: "QUEUED" },
  { label: "Submitted", value: "SUBMITTED" },
  { label: "Failed", value: "FAILED" },
  { label: "Delivered", value: "DELIVERED" },
  { label: "Rejected", value: "REJECTED" },
  { label: "Undelivered", value: "UNDELIVERED" },
  { label: "Expired", value: "EXPIRED" },
  { label: "Uncertain", value: "UNCERTAIN" },
];

const encodingOptions: Option[] = [
  { label: "GSM-7", value: "GSM-7" },
  { label: "UCS-2", value: "UCS-2" },
];

const DEFAULT_SEARCH_COLUMNS = [
  "createdAt__gt_lt",
  "clientName",
  "countryName",
  "mccmnc",
  "destination",
  "message_id",
  "status",
  "source_addr",
  "vendorName",
];
const DEFAULT_TABLE_COLUMNS = [
  "message_id",
  "destination",
  "source_addr",
  "countryName",
  "mccmnc",
  "status",
  "clientName",
  "vendorName",
  "segmentNumber",
  "failure_reason",
  "createdAt",
];

type DatePresetKey =
  | "today"
  | "yesterday"
  | "custom";

interface DatePresetOption {
  key: DatePresetKey;
  label: string;
}

const DATE_PRESETS: DatePresetOption[] = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
];

const BATCH_SIZE = 100;
const LOAD_MORE_THRESHOLD_PX = 200;

const MessageReport: React.FC = () => {
  const { canUpdate, canDelete, canCreate } = usePagePermissions();
  const [logs, setLogs] = useState<MessageLogData[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isFetchingMore, setIsFetchingMore] = useState(false);
  const [loadedPage, setLoadedPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);

  const [activePreset, setActivePreset] = useState<DatePresetKey>("today");

  const [clientOptions, setClientOptions] = useState<Option[]>([]);
  const [vendorOptions, setVendorOptions] = useState<Option[]>([]);
  const [smppOptions, setSmppOptions] = useState<Option[]>([]);
  const [countryOptions, setCountryOptions] = useState<Option[]>([]);

  const [searchColumns, setSearchColumns] = useState<string[]>(() => {
    const saved = localStorage.getItem("msg_search_columns");
    try {
      const parsed = saved ? JSON.parse(saved) : DEFAULT_SEARCH_COLUMNS;
      return Array.isArray(parsed)
        ? Array.from(new Set([...DEFAULT_SEARCH_COLUMNS, ...parsed]))
        : DEFAULT_SEARCH_COLUMNS;
    } catch (e) {
      return DEFAULT_SEARCH_COLUMNS;
    }
  });

  const [_currentSearchParams, setCurrentSearchParams] = useState<Record<string, any>>({});

  useEffect(() => {
    localStorage.setItem(
      "msg_search_columns",
      JSON.stringify(searchColumns),
    );
  }, [searchColumns]);

  const [tableColumns, setTableColumns] = useState<string[]>(() => {
    const saved = localStorage.getItem("msg_table_columns");
    return saved ? JSON.parse(saved) : DEFAULT_TABLE_COLUMNS;
  });

  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [appliedFilters, setAppliedFilters] = useState<Record<string, string>>({});

  // Message Log Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [viewLog, setViewLog] = useState<MessageLogData | null>(null);

  // Manage Route Group Modal (In-place)
  const [activeRouteGroup, setActiveRouteGroup] = useState<string | null>(null);
  const [activeRouteGroupId, setActiveRouteGroupId] = useState<number | null>(null);
  const [activeCountryName, setActiveCountryName] = useState<string | null>(null);
  const [isRouteModalOpen, setIsRouteModalOpen] = useState(false);

  const [contextMenuPos, setContextMenuPos] = useState<{ x: number; y: number } | null>(null);
  const [selectedRowLog, setSelectedRowLog] = useState<MessageLogData | null>(null);

  const location = useLocation();
  const moduleName = location.pathname.split("/").pop() || "messageReport";
  const abortControllerRef = useRef<AbortController | null>(null);

  const tableWrapperRef = useRef<HTMLDivElement>(null);
  const isAtTopRef = useRef(true);

  const extractOptions = (
    response: any,
    labelKey: string,
    valueKey: string,
  ) => {
    let data = [];
    if (response && response.results) data = response.results;
    else if (Array.isArray(response)) data = response;
    else if (response && Array.isArray(response.data)) data = response.data;

    return data.map((item: any) => ({
      label: item[labelKey] || item.name || "Unknown",
      value: item[valueKey] || item.name || String(item.id),
      ...(item.iso2 ? { icon: <CountryFlag iso2={item.iso2} /> } : {}),
    }));
  };

  useEffect(() => {
    const fetchAllOptions = async () => {
      try {
        const [clientsRes, vendorsRes, smppRes, countriesRes] = await Promise.all([
          getClientsApi("client", 1, 1000),
          getVendorsApi("vendor", 1, 1000),
          typeof getSmppApi === "function"
            ? getSmppApi("smpp", 1, 1000)
            : Promise.resolve([]),
          getCountriesApi("country", 1, 1000),
        ]);

        setClientOptions(extractOptions(clientsRes, "name", "name"));
        setVendorOptions(
          extractOptions(vendorsRes, "profileName", "profileName"),
        );
        setSmppOptions(extractOptions(smppRes, "systemID", "systemID"));
        setCountryOptions(extractOptions(countriesRes, "name", "name"));
      } catch (error) {
        console.error("Failed to load filter options", error);
      }
    };
    fetchAllOptions();
  }, []);

  const filterOptionsConfig: ColumnConfig[] = useMemo(
    () => [
      {
        key: "clientName",
        label: "Client",
        type: "text",
        options: clientOptions,
        filterKey: "client__name__icontains",
      },
      {
        key: "countryName",
        label: "Country",
        type: "text",
        options: countryOptions,
        filterKey: "country__name__icontains",
      },
      {
        key: "mccmnc",
        label: "MCCMNC",
        type: "text",
        filterKey: "mccmnc",
      },
      { key: "destination", label: "Destination", type: "text", filterKey: "destination__icontains" },
      { key: "effectiveDestination", label: "Effective Destination", type: "text", filterKey: "effectiveDestination__icontains" },
      { key: "finalVendorDestination", label: "Final Vendor Destination", type: "text", filterKey: "finalVendorDestination__icontains" },
      { key: "text", label: "Text", type: "text", filterKey: "text__icontains" },
      { key: "effectiveMessageText", label: "Effective Text", type: "text", filterKey: "effectiveMessageText__icontains" },
      { key: "finalVendorMessageText", label: "Final Vendor Text", type: "text", filterKey: "finalVendorMessageText__icontains" },
      { key: "message_id", label: "Message ID", type: "text", filterKey: "message_id__icontains" },
      { key: "status", label: "Status", type: "text", options: statusOptions, filterKey: "status__icontains" },
      { key: "source_addr", label: "Sender ID", type: "text", filterKey: "source_addr__icontains" },
      { key: "effectiveSenderId", label: "Effective Sender ID", type: "text", filterKey: "effectiveSenderId__icontains" },
      { key: "finalVendorSenderId", label: "Final Vendor Sender ID", type: "text", filterKey: "finalVendorSenderId__icontains" },
      {
        key: "vendorName",
        label: "Vendor",
        type: "text",
        options: vendorOptions,
        filterKey: "vendor__profileName__icontains",
      },
      {
        key: "smppName",
        label: "SMPP",
        type: "text",
        options: smppOptions,
        filterKey: "smpp__smppHost__icontains",
      },
      { key: "systemId", label: "System ID", type: "text", filterKey: "systemId__icontains" },
      { key: "submission_channel", label: "Submission Channel", type: "text", filterKey: "submission_channel__icontains" },
      { key: "client_reference_id", label: "Client Reference ID", type: "text", filterKey: "client_reference_id__icontains" },
      { key: "dlr_webhook_url", label: "DLR Webhook URL", type: "text", filterKey: "dlr_webhook_url__icontains" },
      { key: "http_api_key_name", label: "HTTP API Key Name", type: "text", filterKey: "http_api_key__name__icontains" },
      { key: "http_api_key_prefix", label: "HTTP API Key Prefix", type: "text", filterKey: "http_api_key__key_prefix__icontains" },
      {
        key: "clientDlrPushed",
        label: "Client DLR Pushed",
        type: "text",
        options: [
          { label: "Yes", value: "true" },
          { label: "No", value: "false" },
        ],
        filterKey: "clientDlrPushed",
      },
      { key: "failure_reason", label: "Failure Reason", type: "text", filterKey: "failure_reason__icontains" },
      {
        key: "createdAt__gt_lt",
        label: "Created At (From / To)",
        type: "date_gt_lt",
        filterKey: "createdAt",
        isSearchOnly: true,
      },
      {
        key: "queued_at__gt_lt",
        label: "Queued At (From / To)",
        type: "date_gt_lt",
        filterKey: "queued_at",
        isSearchOnly: true,
      },
      {
        key: "submitted_at__gt_lt",
        label: "Submitted At (From / To)",
        type: "date_gt_lt",
        filterKey: "submitted_at",
        isSearchOnly: true,
      },
      {
        key: "delivered_at__gt_lt",
        label: "Delivered At (From / To)",
        type: "date_gt_lt",
        filterKey: "delivered_at",
        isSearchOnly: true,
      },
      {
        key: "failed_at__gt_lt",
        label: "Failed At (From / To)",
        type: "date_gt_lt",
        filterKey: "failed_at",
        isSearchOnly: true,
      },
      {
        key: "encoding",
        label: "Encoding",
        type: "text",
        options: encodingOptions,
        isSearchable: false,
      },
      { key: "segmentNumber", label: "Segment Number", type: "text", isSearchable: false },
      { key: "characterCount", label: "Character Count", type: "text", isSearchable: false },
    ],
    [clientOptions, vendorOptions, smppOptions, countryOptions],
  );

  const searchableColumns = filterOptionsConfig.filter((col) => col.isSearchable !== false);

  const tableColumnsConfig: ColumnConfig[] = useMemo(
    () => [
      {
        key: "message_id",
        label: "Message ID",
        type: "text",
        render: (log: any) => (
          <span className="font-mono text-xs text-primary">
            {log.message_id}
          </span>
        ),
      },
      {
        key: "source_addr",
        label: "Sender ID",
        type: "text",
        render: (log: any) => (
          <span className="text-sm">
            {log.source_addr}
          </span>
        ),
      },
      {
        key: "effectiveSenderId",
        label: "Effective Sender ID",
        type: "text",
        render: (log: any) => (
          <span className="text-sm">
            {log.effectiveSenderId || log.effective_sender_id || log.source_addr || "-"}
          </span>
        ),
      },
      {
        key: "finalVendorSenderId",
        label: "Final Vendor Sender ID",
        type: "text",
        render: (log: any) => (
          <span className="text-sm font-mono font-medium text-indigo-600 dark:text-indigo-400">
            {log.finalVendorSenderId || log.final_vendor_sender_id || log.effectiveSenderId || log.source_addr || "-"}
          </span>
        ),
      },


      {
        key: "countryName",
        label: "Country",
        type: "text",
        render: (log: any) => {
          const match = countryOptions.find((opt) => opt.label === log.countryName);
          return (
            <div className="flex items-center gap-1.5 text-sm">
              {match?.icon}
              <span>{log.countryName}</span>
            </div>
          );
        },
      },
      {
        key: "mccmnc",
        label: "MCCMNC",
        type: "text",
        render: (log: any) => {
          const mcc = log.mcc ? String(log.mcc).padStart(3, "0") : "";
          const mnc = log.mnc ? String(log.mnc).padStart(3, "0") : "";
          const combined = mcc && mnc ? `${mcc}${mnc}` : (mcc || mnc || "-");
          return (
            <span className="text-sm font-mono">
              {combined}
            </span>
          );
        },
      },
      {
        key: "destination",
        label: "Destination",
        type: "text",
        render: (log: any) => (
          <span className="text-sm font-medium text-text-primary dark:text-white">
            {log.originalDestination || log.destination}
          </span>
        ),
      },
      {
        key: "text",
        label: "Text",
        type: "text",
        render: (log: any) => (
          <div
            className="max-w-xs truncate text-sm text-text-secondary cursor-pointer hover:text-primary transition-colors"
            title="Click to view full message"
            onClick={(e) => {
              e.stopPropagation();
              setViewLog(log);
              setIsModalOpen(true);
            }}
          >
            {log.text}
          </div>
        ),
      },
      {
        key: "effectiveDestination",
        label: "Effective Destination",
        type: "text",
        render: (log: any) => (
          <span className="text-sm font-mono">
            {log.effectiveDestination || log.effective_destination || log.destination || "-"}
          </span>
        ),
      },
      {
        key: "finalVendorDestination",
        label: "Final Vendor Destination",
        type: "text",
        render: (log: any) => (
          <span className="text-sm font-mono font-medium text-indigo-600 dark:text-indigo-400">
            {log.finalVendorDestination || log.final_vendor_destination || log.effectiveDestination || log.destination || "-"}
          </span>
        ),
      },
      {
        key: "effectiveMessageText",
        label: "Effective Text",
        type: "text",
        render: (log: any) => (
          <div
            className="max-w-xs truncate text-sm text-text-secondary cursor-pointer hover:text-primary transition-colors"
            title={log.effectiveMessageText || log.effective_text || log.text}
            onClick={(e) => {
              e.stopPropagation();
              setViewLog(log);
              setIsModalOpen(true);
            }}
          >
            {log.effectiveMessageText || log.effective_text || log.text || "-"}
          </div>
        ),
      },
      {
        key: "finalVendorMessageText",
        label: "Final Vendor Text",
        type: "text",
        render: (log: any) => (
          <div
            className="max-w-xs truncate text-sm font-mono text-indigo-600 dark:text-indigo-400 cursor-pointer hover:underline transition-colors"
            title={log.finalVendorMessageText || log.final_vendor_text || log.effectiveMessageText || log.text || "-"}
            onClick={(e) => {
              e.stopPropagation();
              setViewLog(log);
              setIsModalOpen(true);
            }}
          >
            {log.finalVendorMessageText || log.final_vendor_text || log.effectiveMessageText || log.text || "-"}
          </div>
        ),
      },
      {
        key: "status",
        label: "Status",
        type: "text",
        render: (log: any) => <StatusBadge status={log.status} />,
      },
      { key: "encoding", label: "Encoding", type: "text" },
      { key: "segmentNumber", label: "Segment", type: "text" },
      { key: "characterCount", label: "Chars", type: "text" },
      { key: "clientName", label: "Client", type: "text" },
      { key: "vendorName", label: "Vendor", type: "text" },
      { key: "smppName", label: "SMPP", type: "text" },
      { key: "systemId", label: "System ID", type: "text" },
      { key: "failure_reason", label: "Failure Reason", type: "text" },
      {
        key: "createdAt",
        label: "Created At",
        type: "date",
        render: (log: any) => (
          <span>
            {log.createdAt ? formatDateTime(log.createdAt) : "-"}
          </span>
        ),
      },
      {
        key: "queued_at",
        label: "Queued At",
        type: "date",
        render: (log: any) => (
          <span>
            {log.queued_at ? formatDateTime(log.queued_at) : "-"}
          </span>
        ),
      },
      {
        key: "submitted_at",
        label: "Submitted At",
        type: "date",
        render: (log: any) => (
          <span>
            {log.submitted_at ? formatDateTime(log.submitted_at) : "-"}
          </span>
        ),
      },

      {
        key: "delivered_at",
        label: "Delivered At",
        type: "date",
        render: (log: any) => (
          <span>
            {log.delivered_at ? formatDateTime(log.delivered_at) : "-"}
          </span>
        ),
      },
      {
        key: "failed_at",
        label: "Failed At",
        type: "date",
        render: (log: any) => (
          <span>
            {log.failed_at ? formatDateTime(log.failed_at) : "-"}
          </span>
        ),
      },
      {
        key: "submission_channel",
        label: "Submission Channel",
        type: "text",
        render: (log: any) => (
          <span className="font-mono text-xs">{log.submission_channel || "-"}</span>
        ),
      },
      {
        key: "client_reference_id",
        label: "Client Reference ID",
        type: "text",
        render: (log: any) => (
          <span className="font-mono text-xs">{log.client_reference_id || "-"}</span>
        ),
      },
      {
        key: "dlr_webhook_url",
        label: "DLR Webhook URL",
        type: "text",
        render: (log: any) => (
          <span className="text-xs break-all">{log.dlr_webhook_url || "-"}</span>
        ),
      },
      {
        key: "http_api_key",
        label: "HTTP API Key",
        type: "text",
        render: (log: any) => (
          <span>{log.http_api_key !== null && log.http_api_key !== undefined ? log.http_api_key : "-"}</span>
        ),
      },
      {
        key: "http_api_key_name",
        label: "HTTP API Key Name",
        type: "text",
        render: (log: any) => <span>{log.http_api_key_name || "-"}</span>,
      },
      {
        key: "http_api_key_prefix",
        label: "HTTP API Key Prefix",
        type: "text",
        render: (log: any) => (
          <span className="font-mono text-xs">{log.http_api_key_prefix || "-"}</span>
        ),
      },
      {
        key: "clientDlrPushed",
        label: "Client DLR Pushed",
        type: "text",
        render: (log: any) => (
          <span
            className={`px-2 py-0.5 rounded-full text-xs font-medium ${log.clientDlrPushed
                ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400"
                : "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-400"
              }`}
          >
            {log.clientDlrPushed ? "Yes" : "No"}
          </span>
        ),
      },
    ],
    [countryOptions],
  );

  useEffect(() => {
    localStorage.setItem("msg_table_columns", JSON.stringify(tableColumns));
  }, [tableColumns]);

  const visibleSearchFields = searchableColumns.filter((col) =>
    searchColumns.includes(col.key),
  );

  const visibleTableFields = tableColumns
    .map((key) => tableColumnsConfig.find((col) => col.key === key))
    .filter((col): col is ColumnConfig => Boolean(col));

  const fetchLogs = async (
    overrideParams?: Record<string, any>,
    page: number = 1,
    append: boolean = false,
    silent: boolean = false,
    presetOverride?: DatePresetKey,
  ) => {
    if (silent && (isLoading || isFetchingMore)) return;

    if (abortControllerRef.current) abortControllerRef.current.abort();
    const newController = new AbortController();
    abortControllerRef.current = newController;

    if (!silent) {
      if (append) setIsFetchingMore(true);
      else setIsLoading(true);
    }

    try {
      const currentSearchParams: Record<string, any> = {};
      const sourceFilters = overrideParams !== undefined ? overrideParams : appliedFilters;

      searchColumns.forEach((key) => {
        const value = sourceFilters[key];
        if (value) {
          const colDef = filterOptionsConfig.find((c) => c.key === key);

          if (colDef?.options) {
            const selectedOption = colDef.options.find((opt) => opt.value === value);
            currentSearchParams[colDef.filterKey || key] = selectedOption
              ? selectedOption.value
              : value;
          } else if (colDef?.type === "date") {
            const rawKey = colDef.filterKey || key;
            const baseKey = rawKey.replace(/__exact$/, "").replace(/__range$/, "");
            if (value.includes("T")) {
              const [datePart, timePart] = value.split("T");
              if (timePart === "00:00:00") {
                currentSearchParams[`${baseKey}__range`] = `${datePart}T00:00:00,${datePart}T23:59:59`;
              } else {
                const [hh, mm] = timePart.split(":");
                currentSearchParams[`${baseKey}__range`] = `${datePart}T${hh}:${mm}:00,${datePart}T${hh}:${mm}:59`;
              }
            } else {
              currentSearchParams[`${baseKey}__range`] = `${value}T00:00:00,${value}T23:59:59`;
            }
          } else if (colDef?.type === "date_gt_lt") {
            const rawKey = colDef.filterKey || key;
            const baseKey = rawKey.replace(/__gt_lt$/, "").replace(/__exact$/, "").replace(/__range$/, "");
            const [gt, lt] = value.split(",");
            if (gt && gt.trim() !== "") {
              if (!gt.includes("T")) {
                currentSearchParams[`${baseKey}__gte`] = `${gt}T00:00:00`;
              } else if (gt.split(":").length === 2) {
                currentSearchParams[`${baseKey}__gte`] = `${gt}:00`;
              } else {
                currentSearchParams[`${baseKey}__gte`] = gt;
              }
            }
            if (lt && lt.trim() !== "") {
              if (!lt.includes("T")) {
                currentSearchParams[`${baseKey}__lte`] = `${lt}T23:59:59`;
              } else if (lt.endsWith("T00:00:00")) {
                currentSearchParams[`${baseKey}__lte`] = lt.replace(/T00:00:00$/, "T23:59:59");
              } else if (lt.split(":").length === 2) {
                currentSearchParams[`${baseKey}__lte`] = `${lt}:59`;
              } else {
                currentSearchParams[`${baseKey}__lte`] = lt;
              }
            }
          } else if (key === "mccmnc") {
            const clean = value.replace(/[^0-9]/g, "");
            if (clean.length > 3) {
              currentSearchParams["mcc"] = clean.substring(0, 3);
              currentSearchParams["mnc"] = clean.substring(3);
            } else if (clean.length > 0) {
              currentSearchParams["mcc"] = clean;
            }
          } else if (colDef?.type === "text") {
            const filterKey = colDef.filterKey || `${key}__icontains`;
            currentSearchParams[filterKey] = value;
          } else {
            currentSearchParams[colDef?.filterKey || key] = value;
          }
        }
      });

      // Apply preset date range for createdAt if no explicit date filter is active
      const currentPreset =
        presetOverride !== undefined ? presetOverride : activePreset;
      const hasExplicitDate =
        currentSearchParams["createdAt__range"] ||
        currentSearchParams["createdAt__gte"] ||
        currentSearchParams["createdAt__lte"] ||
        currentSearchParams["createdAt"];

      if (!hasExplicitDate && currentPreset && currentPreset !== "custom") {
        const range = getPresetDateRange(currentPreset);
        if (range) {
          currentSearchParams["createdAt__range"] = `${range.start},${range.end}`;
        }
      }

      setCurrentSearchParams(currentSearchParams);

      const response = await getMessageLogsApi(
        moduleName,
        page,
        BATCH_SIZE,
        currentSearchParams,
      );

      if (newController.signal.aborted) return;

      if (response && response.results) {
        setLogs((prev) => (append ? [...prev, ...response.results] : response.results));
        setTotalItems(response.count);
        setHasMore(Boolean(response.next));
        setLoadedPage(page);
      } else {
        if (!append) setLogs([]);
        setTotalItems(0);
        setHasMore(false);
      }
    } catch (error: any) {
      if (error.name !== "AbortError") {
        console.error(error);
        if (!silent) toast.error("Failed to fetch message logs.");
      }
    } finally {
      if (abortControllerRef.current === newController) {
        if (!silent) {
          setIsLoading(false);
          setIsFetchingMore(false);
        }
      }
    }
  };

  useEffect(() => {
    fetchLogs(undefined, 1, false);
    return () => {
      if (abortControllerRef.current) abortControllerRef.current.abort();
    };
  }, [moduleName, searchColumns]);

  useEffect(() => {
    const handleTimezoneChange = () => {
      fetchLogs(undefined, 1, false);
    };
    window.addEventListener("timezoneChanged", handleTimezoneChange);
    return () => {
      window.removeEventListener("timezoneChanged", handleTimezoneChange);
    };
  }, []);

  useEffect(() => {
    if (activePreset !== "today") return;

    const liveUpdateTimer = setInterval(() => {
      const isFiltering = Object.values(appliedFilters).some((val) => Boolean(val && val.trim() !== ""));

      const currentGlobalPath = window.location.pathname === "/" ? "/dashboard" : window.location.pathname;
      const isTabActive = currentGlobalPath === location.pathname || currentGlobalPath.startsWith(`${location.pathname}/`);

      if (isAtTopRef.current && !isFiltering && isTabActive) {
        fetchLogs(appliedFilters, 1, false, true);
      }
    }, 5000);

    return () => clearInterval(liveUpdateTimer);
  }, [appliedFilters, isLoading, isFetchingMore, location.pathname, activePreset]);

  useEffect(() => {
    const scrollEl = tableWrapperRef.current?.querySelector<HTMLDivElement>(
      ".custom-scrollbar",
    );
    if (!scrollEl) return;

    const handleScroll = () => {
      isAtTopRef.current = scrollEl.scrollTop === 0;

      if (isLoading || isFetchingMore || !hasMore) return;
      const { scrollTop, scrollHeight, clientHeight } = scrollEl;
      if (scrollHeight - scrollTop - clientHeight < LOAD_MORE_THRESHOLD_PX) {
        fetchLogs(appliedFilters, loadedPage + 1, true);
      }
    };

    scrollEl.addEventListener("scroll", handleScroll);
    return () => scrollEl.removeEventListener("scroll", handleScroll);
  }, [isLoading, isFetchingMore, hasMore, loadedPage, appliedFilters, logs.length]);

  const handleFilterChange = (key: string, value: string) => {
    const colDef = filterOptionsConfig.find((c) => c.key === key);
    if (
      (colDef?.type === "date" || colDef?.type === "date_gt_lt") &&
      value &&
      value.replace(/,/g, "").trim() !== ""
    ) {
      setActivePreset("custom");
    }
    setFilterValues((prev) => ({ ...prev, [key]: value }));
  };

  const handlePresetClick = (presetKey: DatePresetKey) => {
    if (activePreset === presetKey) return;
    setActivePreset(presetKey);
    const nextFilters = { ...filterValues };
    filterOptionsConfig.forEach((c) => {
      if (c.type === "date" || c.type === "date_gt_lt") {
        delete nextFilters[c.key];
      }
    });
    setFilterValues(nextFilters);
    setAppliedFilters(nextFilters);
    fetchLogs(nextFilters, 1, false, false, presetKey);
  };

  const handleSearch = () => {
    setAppliedFilters(filterValues);
    const hasExplicitDate = Object.entries(filterValues).some(([k, v]) => {
      if (!v || String(v).replace(/,/g, "").trim() === "") return false;
      const colDef = filterOptionsConfig.find((c) => c.key === k);
      return colDef?.type === "date" || colDef?.type === "date_gt_lt";
    });
    if (hasExplicitDate) {
      setActivePreset("custom");
      fetchLogs(filterValues, 1, false, false, "custom");
    } else {
      const presetToUse = (activePreset && activePreset !== "custom") ? activePreset : "today";
      setActivePreset(presetToUse);
      fetchLogs(filterValues, 1, false, false, presetToUse);
    }
  };

  const handleClearFilters = () => {
    setActivePreset("today");
    setFilterValues({});
    setAppliedFilters({});
    fetchLogs({}, 1, false, false, "today");
  };

  const handleContextMenu = (e: React.MouseEvent, log: MessageLogData) => {
    e.preventDefault();
    setContextMenuPos({ x: e.clientX, y: e.clientY });
    setSelectedRowLog(log);
  };

  const handleOpenRouteModal = async (log: MessageLogData) => {
    const clientName = log.clientName || "";
    const vendorName = log.vendorName || "";
    const targetName = clientName || vendorName;
    const countryName = log.countryName || "";

    setActiveCountryName(countryName || null);

    if (!targetName) {
      toast.error("No Client or Vendor associated with this route.");
      return;
    }

    const exactRouteGroupId = log.client_route_group_id || log.vendor_route_group_id;
    if (exactRouteGroupId) {
      setActiveRouteGroup(targetName);
      setActiveRouteGroupId(exactRouteGroupId);
      setIsRouteModalOpen(true);
      return;
    }

    try {
      if (clientName) {
        const clientRes: any = await getClientsApi("client", 1, 10, { name: clientName });
        const clientList = clientRes?.results || (Array.isArray(clientRes) ? clientRes : []);
        if (clientList.length > 0) {
          const c = clientList[0];
          const matchedRouteGroup = c.routeGroup || c.customRoute || c.routeGroupName || c.customRouteName;
          if (matchedRouteGroup) {
            setActiveRouteGroup(c.routeGroupName || c.customRouteName || targetName);
            setActiveRouteGroupId(typeof matchedRouteGroup === 'object' ? matchedRouteGroup.id : matchedRouteGroup);
            setIsRouteModalOpen(true);
            return;
          }
        }
      }

      if (vendorName) {
        const subRouteRes: any = await getCustomRoutesApi("customRoute", 1, 10, {
          terminatingVendorProfileName__icontains: vendorName,
        });
        const subList = subRouteRes?.results || (Array.isArray(subRouteRes) ? subRouteRes : []);
        if (subList.length > 0 && subList[0].routeGroup) {
          setActiveRouteGroup(subList[0].routeGroupName || targetName);
          setActiveRouteGroupId(Number(subList[0].routeGroup));
          setIsRouteModalOpen(true);
          return;
        }
      }

      setActiveRouteGroup(targetName);
      setActiveRouteGroupId(null);
      setIsRouteModalOpen(true);
    } catch (e) {
      console.error("Failed to resolve route group", e);
      setActiveRouteGroup(targetName);
      setActiveRouteGroupId(null);
      setIsRouteModalOpen(true);
    }
  };

  const connectedRouteTarget = selectedRowLog
    ? (selectedRowLog.clientName || selectedRowLog.vendorName)
    : null;

  const menuItems: ContextMenuItem[] = selectedRowLog ? [
    {
      label: "View Full Message",
      icon: <Eye size={16} />,
      onClick: () => {
        setViewLog(selectedRowLog);
        setIsModalOpen(true);
      },
    },
    ...(connectedRouteTarget ? [
      {
        label: `View Custom Route (${connectedRouteTarget})`,
        icon: <Route size={16} />,
        onClick: () => handleOpenRouteModal(selectedRowLog),
      },
    ] : []),
  ] : [];

  const tableHeaders = ["S.N.", ...visibleTableFields.map((col) => col.label)];
  const getBaseLabel = (label: string) => (label ? label.split(" (")[0].trim() : "");

  return (
    <div className="w-full" onClick={() => setContextMenuPos(null)}>
      <div className="mb-2.5 sm:mb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <h1 className="text-2xl font-semibold text-text-primary dark:text-white mr-2">
            Live Report
          </h1>
          <div className="relative z-20">
            <AdvancedFilter
              columns={tableColumnsConfig}
              selectedColumns={tableColumns}
              defaultColumns={DEFAULT_TABLE_COLUMNS}
              onFilter={setTableColumns}
              onClear={() => setTableColumns(DEFAULT_TABLE_COLUMNS)}
              buttonLabel="Columns"
              enableReorder={true}
            />
          </div>

          <div className="relative z-20">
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
          <span className="text-text-primary dark:text-white">Report</span>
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
                placeholder={`Select ${baseLabel}`}
                allowCustomValue={true}
              />
            );
          }
          if (col.type === "date") {
            return (
              <DatePicker
                key={col.key}
                label={`Search ${baseLabel}`}
                showTimeSelect={true}
                selected={
                  filterValues[col.key] ? parseDateValue(filterValues[col.key]) : null
                }
                dateMode={
                  filterValues[col.key] ? (filterValues[col.key].includes("T") ? "specific_time" : "whole_day") : undefined
                }
                onChange={(val: Date | null, mode?: DatePickerMode) =>
                  handleFilterChange(col.key, val ? (mode === "specific_time" ? formatLocalDateTime(val) : formatLocalDate(val)) : "")
                }
                placeholder="Select Date & Time"
              />
            );
          }
          if (col.type === "date_gt_lt") {
            const [gtStr, ltStr] = (filterValues[col.key] || "").split(",");
            return (
              <React.Fragment key={col.key}>
                <DatePicker
                  label={`Search ${baseLabel} (From)`}
                  showTimeSelect={true}
                  isEndTime={false}
                  selected={gtStr ? parseDateValue(gtStr) : null}
                  dateMode={gtStr ? (gtStr.includes("T") ? "specific_time" : "whole_day") : undefined}
                  onChange={(val: Date | null, mode?: DatePickerMode) => {
                    const newGt = val ? (mode === "specific_time" ? formatLocalDateTime(val) : formatLocalDate(val)) : "";
                    const currentLt = ltStr || "";
                    handleFilterChange(
                      col.key,
                      newGt || currentLt ? `${newGt},${currentLt}` : "",
                    );
                  }}
                  placeholder="Select Date & Time"
                />
                <DatePicker
                  label={`Search ${baseLabel} (To)`}
                  showTimeSelect={true}
                  isEndTime={true}
                  selected={ltStr ? parseDateValue(ltStr) : null}
                  dateMode={ltStr ? (ltStr.includes("T") ? "specific_time" : "whole_day") : undefined}
                  onChange={(val: Date | null, mode?: DatePickerMode) => {
                    const newLt = val ? (mode === "specific_time" ? formatLocalDateTime(val) : formatLocalDate(val)) : "";
                    const currentGt = gtStr || "";
                    handleFilterChange(
                      col.key,
                      currentGt || newLt ? `${currentGt},${newLt}` : "",
                    );
                  }}
                  placeholder="Select Date & Time"
                />
              </React.Fragment>
            );
          }
          return (
            <Input
              key={col.key}
              type={col.type || "text"}
              label={`Search ${baseLabel}`}
              value={filterValues[col.key] || ""}
              onChange={(e) => handleFilterChange(col.key, e.target.value)}
              placeholder={`Search ${baseLabel}`}
            />
          );
        })}
      </FilterCard>

      <div ref={tableWrapperRef}>
        <DataTable
          serverSide={true}
          data={logs}
          totalItems={totalItems}
          rowsPerPage={BATCH_SIZE}
          headers={tableHeaders}
          isLoading={isLoading}
          showCountOnly={true}
          density="compact"
          headerActions={
            <div className="flex flex-wrap gap-1.5 sm:gap-2 items-center justify-end">
              {DATE_PRESETS.map((preset) => {
                const isActive = activePreset === preset.key;
                return (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => handlePresetClick(preset.key)}
                    className={`px-3 py-1 text-xs font-medium rounded-lg border transition-all duration-200 focus:outline-none shadow-xs ${isActive
                      ? "bg-primary text-white border-primary dark:bg-primary dark:border-primary"
                      : "bg-white text-text-secondary border-gray-200 hover:border-primary hover:text-primary dark:bg-gray-800 dark:border-gray-700 dark:text-gray-300 dark:hover:border-primary"
                      }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          }
          onReorderColumns={(fromIdx, toIdx) => {
            setTableColumns((prev) => {
              const validKeys = prev.filter(key => tableColumnsConfig.some(c => c.key === key));
              const next = [...validKeys];
              const [moved] = next.splice(fromIdx, 1);
              next.splice(toIdx, 0, moved);
              return next;
            });
          }}
          renderRow={(log, index) => (
            <tr
              key={log.id || index}
              onContextMenu={(e) => handleContextMenu(e, log)}
            {...getDoubleTapProps((x, y) => handleContextMenu({ preventDefault: () => {}, clientX: x, clientY: y } as unknown as React.MouseEvent, log))}
              className="hover:bg-gray-50 dark:hover:bg-gray-700 border-b border-gray-200 dark:border-gray-700 transition-colors cursor-context-menu"
            >
              <td className="px-4 py-4 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap">
                {index + 1}
              </td>
              {visibleTableFields.map((col) => {
                const cellData = (log as any)[col.key];
                if (col.key === "message_id") {
                  return (
                    <td
                      key={col.key}
                      className="px-4 py-4 text-sm font-semibold text-primary cursor-pointer hover:underline whitespace-nowrap"
                      onClick={() => {
                        setViewLog(log);
                        setIsModalOpen(true);
                      }}
                    >
                      {cellData || "-"}
                    </td>
                  );
                }
                if (col.render) {
                  return (
                    <td
                      key={col.key}
                      className="px-4 py-4 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap"
                    >
                      {col.render(log)}
                    </td>
                  );
                }
                return (
                  <td
                    key={col.key}
                    className="px-4 py-4 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap"
                  >
                    {cellData || "-"}
                  </td>
                );
              })}
            </tr>
          )}
        />
        {isFetchingMore && (
          <div className="text-center text-xs text-text-secondary dark:text-gray-400 py-2">
            Loading more...
          </div>
        )}
      </div>

      <ContextMenu position={contextMenuPos} items={menuItems} onClose={() => setContextMenuPos(null)} />

      <MessageReportModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        viewLog={viewLog}
      />

      <SubRouteTableModal
        isOpen={isRouteModalOpen}
        onClose={() => {
          setIsRouteModalOpen(false);
          setActiveRouteGroup(null);
          setActiveRouteGroupId(null);
          setActiveCountryName(null);
        }}
        routeGroup={activeRouteGroup}
        routeGroupId={activeRouteGroupId}
        initialCountryName={activeCountryName}
        moduleName="customRoute"
        canCreate={canCreate}
        canUpdate={canUpdate}
        canDelete={canDelete}
      />
    </div>
  );
};

export default MessageReport;