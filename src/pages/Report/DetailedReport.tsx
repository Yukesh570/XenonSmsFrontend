import React, { useState, useEffect, useRef } from "react";
import { Home, Eye, Download, FileText } from "lucide-react";
import { NavLink } from "react-router-dom";
import { toast } from "react-toastify";

import {
  getDetailedReportsApi,
  downloadDetailedReportCsvApi,
  type DetailedReportData,
} from "../../api/reportApi/detailedReportApi";
import { DetailedReportModal } from "../../components/modals/Report/DetailedReportModal";
import { HttpDlrLogsModal } from "../../components/modals/Report/HttpDlrLogsModal";
import { handleCsvExportWithApi } from "../../helper/csvExport";

import Input from "../../components/ui/Input";
import Select from "../../components/ui/Select";
import DatePicker, { parseDateValue, type DatePickerMode } from "../../components/ui/DatePicker";
import DataTable from "../../components/ui/DataTable";
import FilterCard from "../../components/ui/FilterCard";
import MultiSelectDropdown from "../../components/ui/MultiSelectDropdown";
import AdvancedFilter, {
  type FilterColumn,
} from "../../components/ui/AdvancedFilter";
import ContextMenu, {
  type ContextMenuItem,
} from "../../components/ui/ContextMenu";
import {
  formatDateTime,
  getPresetDateRange,
  formatLocalDate,
  formatLocalDateTime,
  convertZonedDateTimeStringToUTC,
} from "../../helper/dateFormatter";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { CountryFlag } from "../../components/ui/CountryFlag";
import { getCountriesApi } from "../../api/settingApi/countryApi/countryApi";
import { getClientsApi } from "../../api/clientApi/clientApi";
import { getCompaniesApi } from "../../api/companyApi/companyApi";
import { getVendorsApi } from "../../api/connectivityApi/vendorApi";
import { getTimezoneApi } from "../../api/settingApi/timezoneApi/timezoneApi";

interface Option {
  label: string;
  value: string;
  icon?: React.ReactNode;
}

const EXPORT_FIELD_MAPPING: Record<string, string> = {
  destination: "destination",
  effective_destination: "effective_destination",
  final_vendor_destination: "final_vendor_destination",
  original_text: "original_text",
  effective_text: "effective_text",
  final_vendor_text: "final_vendor_text",
  text_message_id: "text_message_id",
  countryName: "message__country__name",
  countryMCC: "countryMCC",
  operatorMNC: "formatted_mnc",
  client: "client",
  company: "message__client__company__name",
  vendor: "vendor",
  senderId: "senderId",
  effectiveSenderId: "message__effectiveSenderId",
  final_vendor_sender_id: "final_vendor_sender_id",
  vendor_msg_id: "vendor_msg_id",
  content: "text",
  submitStatus: "submitStatus",
  base_client_charge: "base_client_charge",
  base_vendor_charge: "base_vendor_charge",
  clientRate: "clientRate",
  client_charge: "client_charge",
  vendorRate: "vendorRate",
  vendor_charge: "vendor_charge",
  part_total: "part_total",
  request_time: "request_time",
  delivery_time: "delivery_time",
  encoding: "message__encoding",
  characterCount: "message__characterCount",
  failure_reason: "message__failure_reason",
  message_queued_at: "message__queued_at",
  message_delivered_at: "message__delivered_at",
  message_failed_at: "message__failed_at",
};

type FilterColumnType =
  | "number"
  | "boolean"
  | "date"
  | "date_gt_lt"
  | "text"
  | "multi-select"
  | "number_range"
  | "number_gt_lt";

interface ColumnConfig extends Omit<FilterColumn, "type" | "key" | "label"> {
  key: string;
  label: string;
  type?: FilterColumnType;
  render?: (data: DetailedReportData) => React.ReactNode;
  options?: Option[];
  filterKey?: string;
  isSearchOnly?: boolean;
  isSearchable?: boolean;
  tableLabel?: string;
}

const statusOptions: Option[] = [
  { label: "Queued", value: "QUEUED" },
  { label: "Delivered", value: "DELIVERED" },
  { label: "Submitted", value: "SUBMITTED" },
  { label: "Failed", value: "FAILED" },
  { label: "Rejected", value: "REJECTED" },
  { label: "Expired", value: "EXPIRED" },
  { label: "Undelivered", value: "UNDELIVERED" },
  { label: "Uncertain", value: "UNCERTAIN" },
];

type DatePresetKey =
  | "today"
  | "yesterday"
  | "2days"
  | "7days"
  | "15days"
  | "30days"
  | "custom";

interface DatePresetOption {
  key: DatePresetKey;
  label: string;
}

const DATE_PRESETS: DatePresetOption[] = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "2days", label: "2 Days" },
  { key: "7days", label: "7 Days" },
  { key: "15days", label: "15 Days" },
  { key: "30days", label: "30 Days" },
];

const DEFAULT_SEARCH_COLUMNS = [
  "company",
  "client",
  "vendor",
  "countryName",
  "destination",
  "original_text",
  "text_message_id",
  "senderId",
  "countryMCC",
  "operatorMNC",
  "submitStatus",
  "failure_reason",
  "request_time__gt_lt",
];
const DEFAULT_TABLE_COLUMNS = [
  "text_message_id",
  "destination",
  "effective_destination",
  "final_vendor_destination",
  "countryMCC",
  "operatorMNC",
  "senderId",
  "effectiveSenderId",
  "final_vendor_sender_id",
  "countryName",
  "submitStatus",
  "original_text",
  "content",
  "client",
  "company",
  "vendor",
  "failure_reason",
  "request_time",
  "message_delivered_at",
  "message_failed_at",
];

const BATCH_SIZE = 100;
const LOAD_MORE_THRESHOLD_PX = 200;

const DetailedReport: React.FC = () => {
  const [reports, setReports] = useState<DetailedReportData[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isFetchingMore, setIsFetchingMore] = useState(false);
  const [loadedPage, setLoadedPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [currencySymbol, setCurrencySymbol] = useState("$");

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [viewLog, setViewLog] = useState<DetailedReportData | null>(null);
  const [isDlrModalOpen, setIsDlrModalOpen] = useState(false);
  const [dlrMessageId, setDlrMessageId] = useState<string | null>(null);

  const [contextMenuPos, setContextMenuPos] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [selectedRowLog, setSelectedRowLog] =
    useState<DetailedReportData | null>(null);

  const [activePreset, setActivePreset] = useState<DatePresetKey>("today");

  const [searchColumns, setSearchColumns] = useState<string[]>(() => {
    const saved = localStorage.getItem("detailed_search_columns");
    return saved ? JSON.parse(saved) : DEFAULT_SEARCH_COLUMNS;
  });

  useEffect(() => {
    localStorage.setItem(
      "detailed_search_columns",
      JSON.stringify(searchColumns),
    );
  }, [searchColumns]);

  const [tableColumns, setTableColumns] = useState<string[]>(() => {
    const saved = localStorage.getItem("detailed_table_columns");
    return saved ? JSON.parse(saved) : DEFAULT_TABLE_COLUMNS;
  });

  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const abortControllerRef = useRef<AbortController | null>(null);
  const currentSearchParamsRef = useRef<Record<string, string>>({});

  const [countryOptions, setCountryOptions] = useState<Option[]>([]);
  const [clientOptions, setClientOptions] = useState<Option[]>([]);
  const [companyOptions, setCompanyOptions] = useState<Option[]>([]);
  const [vendorOptions, setVendorOptions] = useState<Option[]>([]);
  const [timezoneOptions, setTimezoneOptions] = useState<Option[]>([]);
  const [selectedTimezone, setSelectedTimezone] = useState<string>("");

  useEffect(() => {
    const fetchOptions = async () => {
      try {
        const [countriesRes, clientsRes, companiesRes, vendorsRes, timezonesRes] = await Promise.all([
          getCountriesApi("country", 1, 1000),
          getClientsApi("client", 1, 1000),
          getCompaniesApi("company", 1, 1000),
          getVendorsApi("vendor", 1, 1000),
          getTimezoneApi("timezone", 1, 1000),
        ]);

        const formatOptions = (res: any, extraFormat?: (item: any) => any) => {
          const data = res.results || (Array.isArray(res) ? res : []);
          return data.map((item: any) => ({
            label: item.name || "Unknown",
            value: item.name || String(item.id),
            ...(extraFormat ? extraFormat(item) : {})
          }));
        };

        setCountryOptions(
          formatOptions(countriesRes, (item) => (item.iso2 ? { icon: <CountryFlag iso2={item.iso2} /> } : {}))
        );
        setClientOptions(formatOptions(clientsRes));
        setCompanyOptions(formatOptions(companiesRes));
        setVendorOptions(formatOptions(vendorsRes, (item) => ({
          label: item.profileName || item.company_name || "Unknown",
          value: item.profileName || String(item.id)
        })));
        const rawTz = (timezonesRes as any)?.results || (timezonesRes as any)?.data?.results || (timezonesRes as any)?.data || timezonesRes;
        const tzList = Array.isArray(rawTz) ? rawTz : [];
        setTimezoneOptions(
          tzList
            .filter((t: any) => t?.name)
            .map((t: any) => ({
              label: t.utcOffset ? `${t.name} (${t.utcOffset})` : String(t.name),
              value: String(t.name),
            }))
        );
      } catch (error) {
        console.error("Failed to fetch dropdown options", error);
      }
    };
    fetchOptions();
  }, []);

  const tableWrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    localStorage.setItem(
      "detailed_table_columns",
      JSON.stringify(tableColumns),
    );
  }, [tableColumns]);

const allColumns: ColumnConfig[] = [
    {
      key: "company",
      label: "Company",
      type: "text",
      options: companyOptions,
      filterKey: "message__client__company__name__icontains",
    },
    {
      key: "client",
      label: "Client",
      type: "text",
      options: clientOptions,
      filterKey: "client__icontains",
    },
    {
      key: "vendor",
      label: "Vendor",
      type: "text",
      options: vendorOptions,
      filterKey: "vendor__icontains",
    },
    {
      key: "failure_reason",
      label: "Failure Reason",
      type: "text",
      filterKey: "message__failure_reason__icontains",
    },
    {
      key: "submission_channel",
      label: "Submission Channel",
      type: "text",
      filterKey: "message__submission_channel__icontains",
      render: (log) => {
        const channel = log.submission_channel?.toUpperCase();
        if (!channel) return <span>-</span>;
        const badgeClass =
          channel === "HTTP"
            ? "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300"
            : channel === "SMPP"
              ? "bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300"
              : "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300";
        return (
          <span
            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${badgeClass}`}
          >
            {channel}
          </span>
        );
      },
    },
    {
      key: "client_reference_id",
      label: "Client Reference ID",
      type: "text",
      filterKey: "message__client_reference_id__icontains",
      render: (log) => (
        <span className="font-mono text-xs">{log.client_reference_id || "-"}</span>
      ),
    },
    {
      key: "dlr_webhook_url",
      label: "DLR Webhook URL",
      type: "text",
      filterKey: "message__dlr_webhook_url__icontains",
      render: (log) => (
        <span className="text-xs break-all">{log.dlr_webhook_url || "-"}</span>
      ),
    },
    {
      key: "http_api_key_id",
      label: "HTTP API Key ID",
      type: "text",
      isSearchable: false,
      render: (log) => (
        <span>
          {log.http_api_key_id !== null && log.http_api_key_id !== undefined
            ? log.http_api_key_id
            : "-"}
        </span>
      ),
    },
    {
      key: "http_api_key_name",
      label: "HTTP API Key Name",
      type: "text",
      filterKey: "message__http_api_key__name__icontains",
      render: (log) => <span>{log.http_api_key_name || "-"}</span>,
    },
    {
      key: "http_api_key_prefix",
      label: "HTTP API Key Prefix",
      type: "text",
      filterKey: "message__http_api_key__key_prefix__icontains",
      isSearchOnly: true,
    },
    {
      key: "clientDlrPushed",
      label: "Client DLR Pushed",
      type: "text",
      options: [
        { label: "Yes", value: "true" },
        { label: "No", value: "false" },
      ],
      filterKey: "message__clientDlrPushed",
      render: (log) => (
        <span
          className={`px-2 py-0.5 rounded-full text-xs font-medium ${
            log.clientDlrPushed
              ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400"
              : "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-400"
          }`}
        >
          {log.clientDlrPushed ? "Yes" : "No"}
        </span>
      ),
    },
    {
      key: "countryName",
      label: "Country",
      type: "text",
      options: countryOptions,
      filterKey: "message__country__name",
      render: (log) => {
        const match = countryOptions.find(
          (opt) => opt.label === log.countryName,
        );
        return (
          <div className="flex items-center gap-1.5 text-sm font-medium text-text-primary dark:text-white">
            {match?.icon}
            <span>{log.countryName}</span>
          </div>
        );
      },
    },
    {
      key: "destination",
      label: "Destination",
      type: "text",
      filterKey: "destination__icontains",
      render: (log) => (
        <span className="text-sm font-medium text-text-primary dark:text-white">
          {log.originalDestination || (log as any).original_destination || log.destination}
        </span>
      ),
    },
    {
      key: "text_message_id",
      label: "Message ID",
      type: "text",
      filterKey: "text_message_id__icontains",
      render: (log) => (
        <span className="font-mono text-xs text-primary">
          {log.text_message_id || "-"}
        </span>
      ),
    },
    {
      key: "vendor_msg_id",
      label: "Vendor Msg ID",
      type: "text",
      filterKey: "vendor_msg_id__icontains",
    },
    {
      key: "senderId",
      label: "Sender ID",
      type: "text",
      filterKey: "senderId__icontains",
    },
    {
      key: "parent_message_id",
      label: "Parent Message ID",
      type: "text",
      filterKey: "message__message_id__icontains",
      isSearchOnly: true,
    },
    {
      key: "countryMCC",
      label: "Country MCC",
      type: "text",
      filterKey: "countryMCC__icontains",
    },
    {
      key: "operatorMNC",
      label: "Operator MNC",
      type: "text",
      filterKey: "operatorMNC__icontains",
    },
    {
      key: "effectiveSenderId",
      label: "Effective Sender ID",
      type: "text",
      filterKey: "effectiveSenderId__icontains",
    },
    {
      key: "final_vendor_sender_id",
      label: "Final Vendor Sender ID",
      type: "text",
      filterKey: "final_vendor_sender_id__icontains",
      render: (data: DetailedReportData) => (
        <span className="font-mono text-sm font-medium text-indigo-600 dark:text-indigo-400">
          {data.final_vendor_sender_id || (data as any).finalVendorSenderId || (data as any).effective_sender_id || (data as any).effectiveSenderId || data.senderId || "-"}
        </span>
      ),
    },
    {
      key: "effective_destination",
      label: "Effective Destination",
      type: "text",
      filterKey: "effective_destination__icontains",
      render: (data: DetailedReportData) => (
        <span className="font-mono text-sm">
          {data.effective_destination || data.effectiveDestination || data.destination || "-"}
        </span>
      ),
    },
    {
      key: "final_vendor_destination",
      label: "Final Vendor Destination",
      type: "text",
      filterKey: "final_vendor_destination__icontains",
      render: (log) => (
        <span className="font-mono text-sm font-medium text-indigo-600 dark:text-indigo-400">
          {log.final_vendor_destination || log.finalVendorDestination || log.effective_destination || (log as any).effectiveDestination || log.destination || "-"}
        </span>
      ),
    },


    // {
    //   key: "config_generation",
    //   label: "Config Generation",
    //   type: "text",
    //   filterKey: "config_generation",
    // },
    // {
    //   key: "processing_latency_us",
    //   label: "Processing Latency (us)",
    //   type: "number",
    //   filterKey: "processing_latency_us",
    // },

    {
      key: "content",
      label: "Text",
      type: "text",
      filterKey: "text__icontains",
      render: (log) => (
        <div
          className="max-w-xs truncate text-sm text-text-secondary cursor-pointer hover:text-primary transition-colors"
          title="Click to view full message"
          onClick={(e) => {
            e.stopPropagation();
            setViewLog(log);
            setIsModalOpen(true);
          }}
        >
          {log.content}
        </div>
      ),
    },
    {
      key: "original_text",
      label: "Original Text",
      type: "text",
      filterKey: "original_text__icontains",
      render: (log) => (
        <div
          className="max-w-xs truncate text-sm text-text-secondary cursor-pointer hover:text-primary transition-colors"
          title={(log as any).original_text || log.content || ""}
          onClick={(e) => {
            e.stopPropagation();
            setViewLog(log);
            setIsModalOpen(true);
          }}
        >
          {(log as any).original_text || log.content || "-"}
        </div>
      ),
    },
    {
      key: "effective_text",
      label: "Effective Text",
      type: "text",
      filterKey: "effective_text__icontains",
      render: (log) => (
        <div
          className="max-w-xs truncate text-sm text-text-secondary cursor-pointer hover:text-primary transition-colors"
          title={log.effective_text || (log as any).effectiveMessageText || log.content || ""}
          onClick={(e) => {
            e.stopPropagation();
            setViewLog(log);
            setIsModalOpen(true);
          }}
        >
          {log.effective_text || (log as any).effectiveMessageText || log.content || "-"}
        </div>
      ),
    },
    {
      key: "final_vendor_text",
      label: "Final Vendor Text",
      type: "text",
      filterKey: "final_vendor_text__icontains",
      render: (log) => (
        <div
          className="max-w-xs truncate text-sm font-mono text-indigo-600 dark:text-indigo-400 cursor-pointer hover:underline transition-colors"
          title={log.final_vendor_text || log.finalVendorMessageText || log.effective_text || (log as any).effectiveMessageText || log.content || "-"}
          onClick={(e) => {
            e.stopPropagation();
            setViewLog(log);
            setIsModalOpen(true);
          }}
        >
          {log.final_vendor_text || log.finalVendorMessageText || log.effective_text || (log as any).effectiveMessageText || log.content || "-"}
        </div>
      ),
    },
    {
      key: "submitStatus",
      label: "Status",
      type: "multi-select",
      options: statusOptions,
      filterKey: "submitStatus__in",
      render: (log) => <StatusBadge status={log.submitStatus} />,
    },

    {
      key: "base_client_charge",
      label: "Base Client Charge",
      tableLabel: `Base Client Charge (${currencySymbol})`,
      type: "number",
      filterKey: "base_client_charge__icontains",
      render: (log: any) => (
        <span className="font-mono">{Number(log.base_client_charge || 0).toFixed(6)}</span>
      ),
    },

    {
      key: "base_vendor_charge",
      label: "Base Vendor Charge",
      tableLabel: `Base Vendor Charge (${currencySymbol})`,
      type: "number",
      filterKey: "base_vendor_charge__icontains",
      render: (log: any) => (
        <span className="font-mono">{Number(log.base_vendor_charge || 0).toFixed(6)}</span>
      ),
    },
    {
      key: "part_total",
      label: "Parts",
      type: "number",
      filterKey: "part_total__icontains",
    },
    {
      key: "senderId",
      label: "Sender ID",
      type: "text",
      isSearchable: false,
    },


    // {
    //   key: "processing_latency_us",
    //   label: "Processing Latency (us)",
    //   type: "number",
    //   isSearchable: false,
    // },
    // {
    //   key: "config_generation",
    //   label: "Config Generation",
    //   type: "number",
    //   isSearchable: false,
    // },
    {
      key: "encoding",
      label: "Encoding",
      type: "text",
      isSearchable: false,
    },
    {
      key: "characterCount",
      label: "Character Count",
      type: "text",
      isSearchable: false,
    },

    {
      key: "translation_type",
      label: "Translation Type",
      type: "text",
      filterKey: "translation_type",
    },

    {
      key: "translation_reason_code",
      label: "Translation Reason Code",
      type: "text",
      filterKey: "translation_reason_code",
    },
    {
      key: "senderTranslationRuleDescription",
      label: "Translation Rule Description",
      type: "text",
      filterKey: "senderTranslationRuleDescription",
    },
    {
      key: "replacementListDescription",
      label: "Replacement List Description",
      type: "text",
      filterKey: "replacementListDescription",
    },
    {
      key: "senderPoolDescription",
      label: "Sender Pool Description",
      type: "text",
      filterKey: "senderPoolDescription",
    },
    {
      key: "request_time",
      label: "Request Time",
      tableLabel: "Request Time",
      type: "date",
      filterKey: "request_time",
      isSearchable: false,
      render: (log) => (
        <span>
          {log.request_time ? formatDateTime(log.request_time) : "-"}
        </span>
      ),
    },
    {
      key: "request_time__gt_lt",
      label: "Request Time (From / To)",
      type: "date_gt_lt",
      filterKey: "request_time",
      isSearchOnly: true,
    },
    {
      key: "delivery_time",
      label: "Delivery Time",
      tableLabel: "Delivery Time",
      type: "date",
      filterKey: "delivery_time",
      isSearchable: false,
      render: (log: any) => (
        <span>
          {log.delivery_time ? formatDateTime(log.delivery_time) : "-"}
        </span>
      ),
    },
    {
      key: "delivery_time__gt_lt",
      label: "Delivery Time (From / To)",
      type: "date_gt_lt",
      filterKey: "delivery_time",
      isSearchOnly: true,
    },

    {
      key: "message_queued_at",
      label: "Queued At",
      tableLabel: "Queued At",
      type: "date",
      filterKey: "message__queued_at",
      isSearchable: false,
      render: (log) => (
        <span>
          {log.message_queued_at ? formatDateTime(log.message_queued_at) : "-"}
        </span>
      ),
    },
    {
      key: "message_queued_at__gt_lt",
      label: "Queued At (From / To)",
      type: "date_gt_lt",
      filterKey: "message__queued_at",
      isSearchOnly: true,
    },
    {
      key: "message_delivered_at",
      label: "Delivered At",
      tableLabel: "Delivered At",
      type: "date",
      filterKey: "message__delivered_at",
      isSearchable: false,
      render: (log) => (
        <span>
          {log.message_delivered_at ? formatDateTime(log.message_delivered_at) : "-"}
        </span>
      ),
    },
    {
      key: "message_delivered_at__gt_lt",
      label: "Delivered At (From / To)",
      type: "date_gt_lt",
      filterKey: "message__delivered_at",
      isSearchOnly: true,
    },
    {
      key: "message_failed_at",
      label: "Failed At",
      tableLabel: "Failed At",
      type: "date",
      filterKey: "message__failed_at",
      isSearchable: false,
      render: (log) => (
        <span>
          {log.message_failed_at ? formatDateTime(log.message_failed_at) : "-"}
        </span>
      ),
    },
    {
      key: "message_failed_at__gt_lt",
      label: "Failed At (From / To)",
      type: "date_gt_lt",
      filterKey: "message__failed_at",
      isSearchOnly: true,
    },
  ];

  const searchableColumns = allColumns.filter(
    (col) => col.isSearchable !== false,
  );
  const visibleSearchFields = searchableColumns.filter((col) =>
    searchColumns.includes(col.key),
  );

  // Map columns according to custom reordered user preference
  const visibleTableFields = tableColumns
    .map((key) => allColumns.find((col) => col.key === key))
    .filter((col): col is ColumnConfig => Boolean(col));

  const tableFilterColumns = allColumns
    .filter((c) => !c.isSearchOnly)
    .map((c) => ({
      key: c.key,
      label: c.tableLabel || c.label,
      type: c.type as FilterColumnType,
    }));

  const handleFilterChange = (key: string, value: string) => {
    const colDef = allColumns.find((c) => c.key === key);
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
    allColumns.forEach((c) => {
      if (c.type === "date" || c.type === "date_gt_lt") {
        delete nextFilters[c.key];
      }
    });
    setFilterValues(nextFilters);
    fetchReports(nextFilters, 1, false, presetKey);
  };

  const fetchReports = async (
    filters: Record<string, string> | null = null,
    page: number = 1,
    append: boolean = false,
    presetOverride?: DatePresetKey,
    timezoneOverride?: string,
  ) => {
    if (abortControllerRef.current) abortControllerRef.current.abort();
    const newController = new AbortController();
    abortControllerRef.current = newController;

    if (append) setIsFetchingMore(true);
    else setIsLoading(true);

    try {
      const activeFilters = filters || filterValues;
      const activeTimezone =
        timezoneOverride !== undefined ? timezoneOverride : selectedTimezone;
      const toBackendDateTime = (dtStr: string) =>
        activeTimezone ? convertZonedDateTimeStringToUTC(dtStr, activeTimezone) : dtStr;
      const currentSearchParams: Record<string, string> = {};

      searchColumns.forEach((key) => {
        const value = activeFilters[key];
        if (value) {
          const columnDef = allColumns.find((c) => c.key === key);

          if (columnDef?.options) {
            const selectedOption = columnDef.options.find(
              (opt) => opt.value === value,
            );
            currentSearchParams[columnDef.filterKey || key] = selectedOption
              ? selectedOption.value
              : value;
          } else if (columnDef?.type === "date") {
            const rawKey = columnDef.filterKey || key;
            const baseKey = rawKey
              .replace(/__exact$/, "")
              .replace(/__range$/, "");
            if (value.includes("T")) {
              const [datePart, timePart] = value.split("T");
              if (timePart === "00:00:00") {
                currentSearchParams[`${baseKey}__range`] = `${toBackendDateTime(`${datePart}T00:00:00`)},${toBackendDateTime(`${datePart}T23:59:59`)}`;
              } else {
                const [hh, mm] = timePart.split(":");
                currentSearchParams[`${baseKey}__range`] = `${toBackendDateTime(`${datePart}T${hh}:${mm}:00`)},${toBackendDateTime(`${datePart}T${hh}:${mm}:59`)}`;
              }
            } else {
              currentSearchParams[`${baseKey}__range`] = `${toBackendDateTime(`${value}T00:00:00`)},${toBackendDateTime(`${value}T23:59:59`)}`;
            }
          } else if (columnDef?.type === "date_gt_lt") {
            const rawKey = columnDef.filterKey || key;
            const baseKey = rawKey
              .replace(/__gt_lt$/, "")
              .replace(/__exact$/, "")
              .replace(/__range$/, "");
            const [gt, lt] = value.split(",");
            if (gt && gt.trim() !== "") {
              let gtStr = gt;
              if (!gt.includes("T")) {
                gtStr = `${gt}T00:00:00`;
              } else if (gt.split(":").length === 2) {
                gtStr = `${gt}:00`;
              }
              currentSearchParams[`${baseKey}__gte`] = toBackendDateTime(gtStr);
            }
            if (lt && lt.trim() !== "") {
              let ltStr = lt;
              if (!lt.includes("T")) {
                ltStr = `${lt}T23:59:59`;
              } else if (lt.endsWith("T00:00:00")) {
                ltStr = lt.replace(/T00:00:00$/, "T23:59:59");
              } else if (lt.split(":").length === 2) {
                ltStr = `${lt}:59`;
              }
              currentSearchParams[`${baseKey}__lte`] = toBackendDateTime(ltStr);
            }
          } else if (
            columnDef?.type === "text" ||
            columnDef?.type === "boolean" ||
            columnDef?.type === "number"
          ) {
            const filterKey = columnDef.filterKey || `${key}__icontains`;
            currentSearchParams[filterKey] = value;
          } else {
            currentSearchParams[columnDef?.filterKey || key] = value;
          }
        }
      });

      // Apply preset date range for request_time if no explicit date filter is active
      const currentPreset =
        presetOverride !== undefined ? presetOverride : activePreset;
      const hasExplicitRequestTime =
        currentSearchParams["request_time__range"] ||
        currentSearchParams["request_time__gte"] ||
        currentSearchParams["request_time__lte"] ||
        currentSearchParams["request_time"];

      if (!hasExplicitRequestTime && currentPreset && currentPreset !== "custom") {
        const range = getPresetDateRange(currentPreset, activeTimezone || undefined);
        if (range) {
          currentSearchParams["request_time__range"] = `${toBackendDateTime(range.start)},${toBackendDateTime(range.end)}`;
        }
      }

      // Keep ref in sync so the Download button always has the latest params
      currentSearchParamsRef.current = currentSearchParams;

      const response: any = await getDetailedReportsApi(
        page,
        BATCH_SIZE,
        currentSearchParams,
      );

      if (newController.signal.aborted) return;
      if (response && response.results) {
        setReports((prev) =>
          append ? [...prev, ...response.results] : response.results,
        );
        setTotalItems(response.count);
        setHasMore(Boolean(response.next));
        setLoadedPage(page);
        if (response.currency?.symbol) {
          setCurrencySymbol(response.currency.symbol);
        }
      } else {
        if (!append) setReports([]);
        setTotalItems(0);
        setHasMore(false);
      }
    } catch (error: any) {
      if (error.name !== "AbortError")
        toast.error("Failed to fetch detailed reports.");
    } finally {
      if (abortControllerRef.current === newController) {
        setIsLoading(false);
        setIsFetchingMore(false);
      }
    }
  };

  useEffect(() => {
    fetchReports(undefined, 1, false);
    return () => {
      if (abortControllerRef.current) abortControllerRef.current.abort();
    };
  }, [searchColumns]);

  useEffect(() => {
    const handleTimezoneChange = () => {
      fetchReports(undefined, 1, false);
    };
    window.addEventListener("timezoneChanged", handleTimezoneChange);
    return () => {
      window.removeEventListener("timezoneChanged", handleTimezoneChange);
    };
  }, []);

  useEffect(() => {
    const scrollEl = tableWrapperRef.current?.querySelector<HTMLDivElement>(
      ".custom-scrollbar",
    );
    if (!scrollEl) return;

    const handleScroll = () => {
      if (isLoading || isFetchingMore || !hasMore) return;
      const { scrollTop, scrollHeight, clientHeight } = scrollEl;
      if (scrollHeight - scrollTop - clientHeight < LOAD_MORE_THRESHOLD_PX) {
        fetchReports(filterValues, loadedPage + 1, true);
      }
    };

    scrollEl.addEventListener("scroll", handleScroll);
    return () => scrollEl.removeEventListener("scroll", handleScroll);
  }, [isLoading, isFetchingMore, hasMore, loadedPage, filterValues, reports.length, selectedTimezone]);

  const handleSearch = () => {
    const hasExplicitDate = Object.entries(filterValues).some(([k, v]) => {
      if (!v || String(v).replace(/,/g, "").trim() === "") return false;
      const colDef = allColumns.find((c) => c.key === k);
      return colDef?.type === "date" || colDef?.type === "date_gt_lt";
    });
    if (hasExplicitDate) {
      setActivePreset("custom");
      fetchReports(undefined, 1, false, "custom");
    } else {
      const presetToUse = (activePreset && activePreset !== "custom") ? activePreset : "today";
      setActivePreset(presetToUse);
      fetchReports(undefined, 1, false, presetToUse);
    }
  };
  const handleClearFilters = () => {
    setActivePreset("today");
    setFilterValues({});
    setSelectedTimezone("");
    fetchReports({}, 1, false, "today", "");
  };

  const handleContextMenu = (e: React.MouseEvent, log: DetailedReportData) => {
    e.preventDefault();
    setContextMenuPos({ x: e.clientX, y: e.clientY });
    setSelectedRowLog(log);
  };

  const menuItems: ContextMenuItem[] = selectedRowLog
    ? [
      {
        label: "View Details",
        icon: <Eye size={16} />,
        onClick: () => {
          setViewLog(selectedRowLog);
          setIsModalOpen(true);
        },
      },
      ...(selectedRowLog.submission_channel === "HTTP"
        ? [
            {
              label: "View HTTP DLR Logs",
              icon: <FileText size={16} />,
              onClick: () => {
                setDlrMessageId(selectedRowLog.text_message_id || null);
                setIsDlrModalOpen(true);
              },
            },
          ]
        : []),
      {
        label: "Download CSV Report",
        icon: <Download size={16} />,
        onClick: () => {
          const hiddenTableFields = allColumns.filter(col => !col.isSearchOnly && !tableColumns.includes(col.key));
          const allExportTableFields = [...visibleTableFields, ...hiddenTableFields];

          const exportFields = ["id", ...allExportTableFields.map(f => EXPORT_FIELD_MAPPING[f.key] || f.key)].join(",");
          const exportHeaders = ["S.N.", ...allExportTableFields.map(f => f.tableLabel || f.label)].join(",");

          handleCsvExportWithApi(downloadDetailedReportCsvApi, {
            ...currentSearchParamsRef.current,
            export_fields: exportFields,
            export_headers: exportHeaders
          });
        },
      },
    ]
    : [];

  const tableHeaders = [
    "S.N.",
    ...visibleTableFields.map((col) => col.tableLabel || col.label),
  ];
  const getBaseLabel = (label: string) =>
    label ? label.split(" (")[0].trim() : "";

  return (
    <div className="container mx-auto" onClick={() => setContextMenuPos(null)}>
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <h1 className="text-2xl font-semibold text-text-primary dark:text-white mr-2">
            Detailed Report
          </h1>
          <div className="relative z-20">
            <AdvancedFilter
              columns={tableFilterColumns as any}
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
              columns={searchableColumns as any}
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
          <span className="text-text-primary dark:text-white">Reports</span>
        </div>
      </div>

      <FilterCard onSearch={handleSearch} onClear={handleClearFilters}>
        {visibleSearchFields.map((col) => {
          const baseLabel = getBaseLabel(col.label || "");
          if (col.type === "multi-select" && col.options) {
            return (
              <MultiSelectDropdown
                key={col.key}
                label={`Search ${baseLabel}`}
                options={col.options}
                selected={filterValues[col.key] ? filterValues[col.key].split(",") : []}
                onChange={(selectedValues) => handleFilterChange(col.key, selectedValues.join(","))}
                placeholder={`Select ${baseLabel}`}
              />
            );
          }
          if (col.options)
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
          if (col.type === "date")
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
              placeholder={`${baseLabel}`}
            />
          );
        })}
        <Select
          label="Timezone"
          value={selectedTimezone}
          onChange={(val) => setSelectedTimezone(val)}
          options={timezoneOptions}
          placeholder="Select Timezone"
        />
      </FilterCard>

      <div ref={tableWrapperRef}>
        <DataTable
          serverSide={true}
          data={reports}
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
              const validKeys = prev.filter(key => allColumns.some(c => c.key === key));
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
              className="hover:bg-gray-50 dark:hover:bg-gray-700 border-b border-gray-200 dark:border-gray-700 cursor-context-menu transition-colors"
            >
              <td className="px-4 py-4 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap">
                {index + 1}
              </td>
              {visibleTableFields.map((col) => {
                const cellData = (log as any)[col.key];
                if (col.key === "text_message_id") {
                  return (
                    <td
                      key={col.key}
                      className="px-4 py-4 text-sm font-semibold text-primary cursor-pointer hover:underline whitespace-nowrap"
                      onClick={() => {
                        setViewLog(log);
                        setIsModalOpen(true);
                      }}
                    >
                      {log.text_message_id || "-"}
                    </td>
                  );
                }
                if (col.render)
                  return (
                    <td
                      key={col.key}
                      className="px-4 py-4 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap"
                    >
                      {col.render(log)}
                    </td>
                  );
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

      <ContextMenu
        position={contextMenuPos}
        items={menuItems}
        onClose={() => setContextMenuPos(null)}
      />

      <DetailedReportModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        viewLog={viewLog}
      />

      <HttpDlrLogsModal
        isOpen={isDlrModalOpen}
        onClose={() => setIsDlrModalOpen(false)}
        messageId={dlrMessageId}
      />
    </div>
  );
};

export default DetailedReport;