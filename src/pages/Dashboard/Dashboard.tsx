import React, { useState, useEffect, useMemo, useContext } from "react";
import {
  MessageSquare,
  Activity,
  Monitor,
  XCircle,
  Users,
  Server,
  ArrowRight,
  TrendingUp,
  Banknote,
  ChevronDown,
  Calendar,
  Globe,
  Clock,
  AlertTriangle,
  Zap,
  Radio,
} from "lucide-react";
import { NavLink } from "react-router-dom";
import StatCard from "../../components/ui/StatCard";
import DataTable from "../../components/ui/DataTable";
import { CountryFlag } from "../../components/ui/CountryFlag";
import { NavItemsContext } from "../../context/navItemsContext";
import { handleLogout } from "../../api/axiosInstance";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
  BarChart,
  Bar,
} from "recharts";
import Button from "../../components/ui/Button";
import ToggleSwitch from "../../components/ui/ToggleSwitch";
import {
  getClientSessionSummaryApi,
  type ClientSessionSummaryData,
} from "../../api/clientSessionApi/clientSessionApi";
import { getVendorsApi } from "../../api/connectivityApi/vendorApi";
import { getNotificationApi, type NotificationData } from "../../api/userActionApi/notificationApi";
import {
  getSmsDailyApi,
  getSmsHourlyApi,
  getDlrStatsApi,
  getRevenueApi,
  getFailureBreakdownApi,
  getVendorPerformanceApi,
  getClientPerformanceApi,
  getGeoBreakdownApi,
  getLatencyStatsApi,
  type SmsHourlyData,
  type RevenueData,
  type FailureBreakdownData,
  type VendorPerformanceData,
  type ClientPerformanceData,
  type GeoBreakdownData,
  type LatencyStatsData,
  getSmsStatsApi,
  type SmsDailyData,
  getFailureReasonCountsApi,
  type FailureReasonCountsData,
} from "../../api/reportApi/smsCountsApi";
import { getDaysAgoInAppTimezone, formatDateTime, getAppTimezone } from "../../helper/dateFormatter";



// DLR colours — stable, not derived from API
const DLR_COLORS: Record<string, string> = {
  Delivered: "#10b981",
  Failed: "#ef4444",
  Undelivered: "#f97316",
  Pending: "#f59e0b",
  Rejected: "#6b7280",
};

interface DashboardProps {
  isActive?: boolean;
}

type TableSort = { columnIndex: number; direction: "asc" | "desc" } | null;

const toggleTableSort = (prev: TableSort, columnIndex: number): TableSort => {
  if (!prev || prev.columnIndex !== columnIndex) {
    return { columnIndex, direction: "asc" };
  }
  return prev.direction === "asc" ? { columnIndex, direction: "desc" } : null;
};

const sortByColumn = <T,>(
  rows: T[],
  sort: TableSort,
  getters: ((row: T) => string | number | null | undefined)[]
): T[] => {
  if (!sort) return rows;
  const getter = getters[sort.columnIndex];
  if (!getter) return rows;
  return [...rows].sort((a, b) => {
    const av = getter(a);
    const bv = getter(b);
    if (av == null && bv == null) return 0;
    if (av == null) return 1;
    if (bv == null) return -1;
    const cmp =
      typeof av === "number" && typeof bv === "number"
        ? av - bv
        : String(av).localeCompare(String(bv), undefined, { numeric: true, sensitivity: "base" });
    return sort.direction === "asc" ? cmp : -cmp;
  });
};

const Dashboard: React.FC<DashboardProps> = ({ isActive = true }) => {
  const { navItems } = useContext(NavItemsContext);
  const clientSessionPath = useMemo(() => {
    const walk = (items: any[]): string | null => {
      for (const item of items) {
        if (!item?.permission?.read) continue;
        if (item.children && item.children.length > 0) {
          const childPath = walk(item.children);
          if (childPath) return childPath;
        } else if (item.url) {
          const clean = String(item.url).replace(/^\/+|\/+$/g, "");
          if (clean === "clientSession" || clean.endsWith("/clientSession")) {
            return `/${clean}`;
          }
        }
      }
      return null;
    };
    return navItems?.results ? walk(navItems.results) : null;
  }, [navItems]);

  const isActiveRef = React.useRef(isActive);
  useEffect(() => {
    const wasInactive = !isActiveRef.current;
    isActiveRef.current = isActive;
    if (wasInactive && isActive) {
      if (activeRangeRef.current === "today") {
        fetchTrafficTraffic("today", true);
      }
    }
  }, [isActive]);
  const [isDark, setIsDark] = useState(
    document.documentElement.classList.contains("dark")
  );

  useEffect(() => {
    const observer = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains("dark"));
    });
    observer.observe(document.documentElement, { attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  // --- Auto-Refresh States (Persisted in LocalStorage) ---
  const [isMetricsLive, setIsMetricsLive] = useState<boolean>(() => {
    const saved = localStorage.getItem("dashboard_metrics_live");
    return saved ? JSON.parse(saved) : true;
  });
  const isMetricsLiveRef = React.useRef(isMetricsLive);

  const [isAnalyticsLive, setIsAnalyticsLive] = useState<boolean>(() => {
    const saved = localStorage.getItem("dashboard_analytics_live");
    return saved ? JSON.parse(saved) : true;
  });
  const isAnalyticsLiveRef = React.useRef(isAnalyticsLive);

  useEffect(() => {
    localStorage.setItem("dashboard_metrics_live", JSON.stringify(isMetricsLive));
    isMetricsLiveRef.current = isMetricsLive;
  }, [isMetricsLive]);

  useEffect(() => {
    localStorage.setItem("dashboard_analytics_live", JSON.stringify(isAnalyticsLive));
    isAnalyticsLiveRef.current = isAnalyticsLive;
  }, [isAnalyticsLive]);

  // --- KPI states ---
  const [totalSms, setTotalSms] = useState<string>("-");
  const [deliveredCount, setDeliveredCount] = useState<string>("-");
  const [failedCount, setFailedCount] = useState<string>("-");
  const [undeliveredCount, setUndeliveredCount] = useState<string>("-");
  const [rejectedCount, setRejectedCount] = useState<string>("-");
  const [deliveryRate, setDeliveryRate] = useState<string>("-");
  const [isStatsLoading, setIsStatsLoading] = useState(true);
  const [activeSessionsCount, setActiveSessionsCount] = useState<number | string>("-");
  const [onlineVendors, setOnlineVendors] = useState<number | string>("-");
  const [onlineClients, setOnlineClients] = useState<number | string>("-");

  // --- Chart states ---
  const [trafficData, setTrafficData] = useState<(SmsHourlyData | SmsDailyData)[]>([]);
  const [dlrData, setDlrData] = useState<{ name: string; value: number; color: string }[]>([]);

  // Dedicated loading states for charts to distinguish empty data from fetching
  const [isTrafficLoading, setIsTrafficLoading] = useState(true);
  const [isDlrLoading, setIsDlrLoading] = useState(true);
  const trafficScrollRef = React.useRef<HTMLDivElement>(null);

  // --- Table / panel states ---
  const [liveSessions, setLiveSessions] = useState<ClientSessionSummaryData[]>([]);
  const [isLiveSessionsLoading, setIsLiveSessionsLoading] = useState(true);
  const [tpsNotifications, setTpsNotifications] = useState<NotificationData[]>([]);
  const [isTpsLoading, setIsTpsLoading] = useState(false);
  const [revenue, setRevenue] = useState<RevenueData | null>(null);



  // --- Analytics: failure / vendor+route / client / geo / latency ---
  const [failureBreakdown, setFailureBreakdown] = useState<FailureBreakdownData[]>([]);
  const [isFailureLoading, setIsFailureLoading] = useState(true);
  const [selectedFailureCategory, setSelectedFailureCategory] = useState<string | null>(null);
  const [failureReasonCounts, setFailureReasonCounts] = useState<FailureReasonCountsData[]>([]);
  const [isFailureReasonCountsLoading, setIsFailureReasonCountsLoading] = useState(true);
  const [vendorPerformance, setVendorPerformance] = useState<VendorPerformanceData[]>([]);
  const [isVendorLoading, setIsVendorLoading] = useState(true);
  const [vendorSort, setVendorSort] = useState<TableSort>(null);
  const [clientPerformance, setClientPerformance] = useState<ClientPerformanceData[]>([]);
  const [isClientLoading, setIsClientLoading] = useState(true);
  const [clientSort, setClientSort] = useState<TableSort>(null);
  const [geoBreakdown, setGeoBreakdown] = useState<GeoBreakdownData[]>([]);
  const [isGeoLoading, setIsGeoLoading] = useState(true);
  const [geoSort, setGeoSort] = useState<TableSort>(null);
  const [latencyStats, setLatencyStats] = useState<LatencyStatsData | null>(null);
  const [isLatencyLoading, setIsLatencyLoading] = useState(true);

  const sortedVendorPerformance = useMemo(
    () =>
      sortByColumn(vendorPerformance, vendorSort, [
        (v) => v.vendor,
        (v) => v.route,
        (v) => v.total,
        (v) => v.deliveryRate,
        (v) => v.avgLatencySeconds,
        (v) => v.peakTps,
        (v) => v.peakLoad,
      ]),
    [vendorPerformance, vendorSort]
  );

  const sortedClientPerformance = useMemo(
    () =>
      sortByColumn(clientPerformance, clientSort, [
        (c) => c.client,
        (c) => c.total,
        (c) => c.deliveryRate,
        (c) => c.avgLatencySeconds,
        (c) => c.peakTps,
        (c) => c.peakLoad,
      ]),
    [clientPerformance, clientSort]
  );

  const sortedGeoBreakdown = useMemo(
    () =>
      sortByColumn(geoBreakdown, geoSort, [
        (g) => g.country,
        (g) => g.total,
        (g) => g.deliveryRate,
      ]),
    [geoBreakdown, geoSort]
  );

  // ─── Date range ──────────────────────────────────────────────────────────────

  type RangeKey = "5m" | "15m" | "1h" | "2h" | "4h" | "today" | "yesterday" | "3d" | "7d" | "30d" | "90d" | "365d" | "all";

  const RANGE_OPTIONS: { key: RangeKey; label: string }[] = [
    { key: "5m", label: "Last 5 Minutes" },
    { key: "15m", label: "Last 15 Minutes" },
    { key: "1h", label: "Last 1 Hour" },
    { key: "2h", label: "Last 2 Hour" },
    { key: "4h", label: "Last 4 Hour" },
    { key: "today", label: "Today" },
    { key: "yesterday", label: "Yesterday" },
    { key: "3d", label: "Last 3 Days" },
    { key: "7d", label: "Last 7 Days" },
    { key: "30d", label: "Last 30 Days" },
    { key: "90d", label: "Last 90 Days" },
    { key: "365d", label: "Last Year" },
  ];

  const [activeRange, setActiveRange] = useState<RangeKey>("today");
  const activeRangeRef = React.useRef<RangeKey>(activeRange);

  useEffect(() => {
    activeRangeRef.current = activeRange;
  }, [activeRange]);
  const [rangeOpen, setRangeOpen] = useState(false);
  const rangeDropdownRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!rangeOpen) return;

    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (rangeDropdownRef.current && !rangeDropdownRef.current.contains(e.target as Node)) {
        setRangeOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setRangeOpen(false);
      }
    };

    const handleDismiss = () => {
      setRangeOpen(false);
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("popstate", handleDismiss);
    document.addEventListener("visibilitychange", handleDismiss);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("popstate", handleDismiss);
      document.removeEventListener("visibilitychange", handleDismiss);
    };
  }, [rangeOpen]);

  const buildParams = (range: RangeKey): Record<string, any> => {
    if (range === "all") return {};
    if (range === "today") {
      const today = getDaysAgoInAppTimezone(0);
      return { today: true, startDate: today, endDate: today };
    }
    if (range === "yesterday") {
      const yesterday = getDaysAgoInAppTimezone(1);
      return { startDate: yesterday, endDate: yesterday };
    }
    const end = new Date();
    const start = new Date();

    if (range === "5m") start.setMinutes(start.getMinutes() - 5);
    else if (range === "15m") start.setMinutes(start.getMinutes() - 15);
    else if (range === "1h") start.setHours(start.getHours() - 1);
    else if (range === "2h") start.setHours(start.getHours() - 2);
    else if (range === "4h") start.setHours(start.getHours() - 4);
    else {
      const days = range === "3d" ? 3 : range === "7d" ? 7 : range === "30d" ? 30 : range === "90d" ? 90 : 365;
      return {
        startDate: getDaysAgoInAppTimezone(days - 1),
        endDate: getDaysAgoInAppTimezone(0),
      };
    }

    return { startDate: start.toISOString(), endDate: end.toISOString() };
  };

  const buildTpsParams = (range: RangeKey): Record<string, any> => {
    const params: Record<string, any> = {
      title: "Client TPS Throttled",
    };

    if (range === "all") return params;

    if (range === "today") {
      const today = getDaysAgoInAppTimezone(0);
      params.createdAt__gte = `${today}T00:00:00`;
      params.createdAt__lte = `${today}T23:59:59`;
      return params;
    }

    if (range === "yesterday") {
      const yesterday = getDaysAgoInAppTimezone(1);
      params.createdAt__gte = `${yesterday}T00:00:00`;
      params.createdAt__lte = `${yesterday}T23:59:59`;
      return params;
    }

    if (range === "5m" || range === "15m" || range === "1h" || range === "2h" || range === "4h") {
      const end = new Date();
      const start = new Date();
      if (range === "5m") start.setMinutes(start.getMinutes() - 5);
      else if (range === "15m") start.setMinutes(start.getMinutes() - 15);
      else if (range === "1h") start.setHours(start.getHours() - 1);
      else if (range === "2h") start.setHours(start.getHours() - 2);
      else if (range === "4h") start.setHours(start.getHours() - 4);

      const pad = (n: number) => String(n).padStart(2, "0");
      const fmt = (d: Date) =>
        `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

      params.createdAt__gte = fmt(start);
      params.createdAt__lte = fmt(end);
      return params;
    }

    const days = range === "3d" ? 3 : range === "7d" ? 7 : range === "30d" ? 30 : range === "90d" ? 90 : 365;
    const start = getDaysAgoInAppTimezone(days - 1);
    const end = getDaysAgoInAppTimezone(0);
    params.createdAt__gte = `${start}T00:00:00`;
    params.createdAt__lte = `${end}T23:59:59`;
    return params;
  };

  // ─── Fetchers ────────────────────────────────────────────────────────────────
  const fetchTrafficTraffic = async (range: RangeKey, isRefetch = false) => {
    if (!isRefetch) setIsTrafficLoading(true);
    try {
      if (range === "today" || range === "yesterday") {
        const data = await getSmsHourlyApi(buildParams(range));
        setTrafficData(data);
      } else {
        const data = await getSmsDailyApi(buildParams(range));
        setTrafficData(data);
      }
    } catch (e) {
      console.error("fetchTrafficTraffic failed", e);
      if (!isRefetch) setTrafficData([]);
    } finally {
      if (!isRefetch) setIsTrafficLoading(false);
    }
  };
  const fetchSmsStats = async (range: RangeKey) => {
    setIsStatsLoading(true);
    try {
      const d = await getSmsStatsApi(buildParams(range));
      setTotalSms(Number(d.count).toLocaleString());
      setDeliveredCount(Number(d.deliveredCount).toLocaleString());
      setFailedCount(Number(d.failedCount).toLocaleString());
      setUndeliveredCount(Number(d.undeliveredCount || 0).toLocaleString());
      setRejectedCount(Number(d.rejectedCount || 0).toLocaleString());
      setDeliveryRate(`${d.deliveryRate}%`);
    } catch (e) {
      console.error("fetchSmsStats failed", e);
    } finally {
      setIsStatsLoading(false);
    }
  };

  const fetchDlrStats = async (range: RangeKey) => {
    setIsDlrLoading(true);
    try {
      const d = await getDlrStatsApi(buildParams(range));
      setDlrData([
        { name: "Delivered", value: d.deliveredPercent || 0, color: DLR_COLORS.Delivered },
        { name: "Failed", value: d.failedPercent || 0, color: DLR_COLORS.Failed },
        { name: "Undelivered", value: d.undeliveredPercent || 0, color: DLR_COLORS.Undelivered },
        { name: "Pending", value: d.pendingPercent || 0, color: DLR_COLORS.Pending },
        { name: "Rejected", value: d.rejectedPercent || 0, color: DLR_COLORS.Rejected },
      ]);
    } catch (e) {
      console.error("fetchDlrStats failed", e);
      setDlrData([]);
    } finally {
      setIsDlrLoading(false);
    }
  };

  const fetchClientSessionSummary = async (isRefetch = false) => {
    if (!isRefetch) setIsLiveSessionsLoading(true);
    try {
      const data = await getClientSessionSummaryApi();
      setLiveSessions(data);

      // Calculate total active sessions directly from the summary data!
      const totalCount = data.reduce((sum, item) => sum + (item.active_sessions || 0), 0);
      setActiveSessionsCount(totalCount);
      setOnlineClients(data.length);
    } catch (e) {
      console.error("fetchClientSessionSummary failed", e);
      if (!isRefetch) {
        setLiveSessions([]);
        setActiveSessionsCount("-");
      }
    } finally {
      if (!isRefetch) setIsLiveSessionsLoading(false);
    }
  };

  const fetchOnlineVendors = async () => {
    try {
      const res = await getVendorsApi("vendor", 1, 1, { bindStatus: "ONLINE", count_only: "true" });
      if (res?.count !== undefined) setOnlineVendors(res.count);
    } catch (e) {
      console.error("fetchOnlineVendors failed", e);
    }
  };

  const fetchTpsNotifications = async (range: RangeKey = activeRangeRef.current) => {
    setIsTpsLoading(true);
    try {
      const res = await getNotificationApi(1, 15, buildTpsParams(range));
      if (res?.results) {
        setTpsNotifications(res.results);
      } else if (Array.isArray(res)) {
        setTpsNotifications(res);
      } else {
        setTpsNotifications([]);
      }
    } catch (e) {
      console.error("fetchTpsNotifications failed", e);
      setTpsNotifications([]);
    } finally {
      setIsTpsLoading(false);
    }
  };

  const parseTpsDescription = (desc?: string) => {
    if (!desc) return { clientName: null, message: "" };
    const clientPrefixMatch = desc.match(/^Client\s+['"]([^'"]+)['"]\s+(.+)$/i);
    if (clientPrefixMatch) {
      return { clientName: clientPrefixMatch[1], message: clientPrefixMatch[2] };
    }
    const quotedMatch = desc.match(/^['"]([^'"]+)['"]\s+(.+)$/);
    if (quotedMatch) {
      return { clientName: quotedMatch[1], message: quotedMatch[2] };
    }
    const unquotedMatch = desc.match(/^([a-zA-Z0-9_\-\s]+?)\s+(exceeded\s+.*)$/i);
    if (unquotedMatch) {
      return { clientName: unquotedMatch[1], message: unquotedMatch[2] };
    }
    return { clientName: null, message: desc };
  };

  const fetchRevenue = async (range: RangeKey) => {
    try {
      const d = await getRevenueApi(buildParams(range));
      setRevenue(d);
    } catch (e) {
      console.error("fetchRevenue failed", e);
    }
  };

  const fetchFailureBreakdown = async (range: RangeKey) => {
    setIsFailureLoading(true);
    try {
      const data = await getFailureBreakdownApi(buildParams(range));
      setFailureBreakdown(data);
    } catch (e) {
      console.error("fetchFailureBreakdown failed", e);
      setFailureBreakdown([]);
    } finally {
      setIsFailureLoading(false);
    }
  };

  const fetchFailureReasonCounts = async (range: RangeKey, category: string) => {
    setIsFailureReasonCountsLoading(true);
    try {
      const data = await getFailureReasonCountsApi({ ...buildParams(range), category });
      setFailureReasonCounts(data);
    } catch (e) {
      console.error("fetchFailureReasonCounts failed", e);
      setFailureReasonCounts([]);
    } finally {
      setIsFailureReasonCountsLoading(false);
    }
  };

  const fetchVendorPerformance = async (range: RangeKey) => {
    setIsVendorLoading(true);
    try {
      const data = await getVendorPerformanceApi(buildParams(range));
      setVendorPerformance(data);
    } catch (e) {
      console.error("fetchVendorPerformance failed", e);
      setVendorPerformance([]);
    } finally {
      setIsVendorLoading(false);
    }
  };

  const fetchClientPerformance = async (range: RangeKey) => {
    setIsClientLoading(true);
    try {
      const data = await getClientPerformanceApi(buildParams(range));
      setClientPerformance(data);
    } catch (e) {
      console.error("fetchClientPerformance failed", e);
      setClientPerformance([]);
    } finally {
      setIsClientLoading(false);
    }
  };

  const fetchGeoBreakdown = async (range: RangeKey) => {
    setIsGeoLoading(true);
    try {
      const data = await getGeoBreakdownApi(buildParams(range));
      setGeoBreakdown(data);
    } catch (e) {
      console.error("fetchGeoBreakdown failed", e);
      setGeoBreakdown([]);
    } finally {
      setIsGeoLoading(false);
    }
  };

  const fetchLatencyStats = async (range: RangeKey) => {
    setIsLatencyLoading(true);
    try {
      const d = await getLatencyStatsApi(buildParams(range));
      setLatencyStats(d);
    } catch (e) {
      console.error("fetchLatencyStats failed", e);
      setLatencyStats(null);
    } finally {
      setIsLatencyLoading(false);
    }
  };


  // ─── Effects ─────────────────────────────────────────────────────────────────

  const refreshTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!isActive) return;

    const refreshData = () => {
      fetchFailureBreakdown(activeRange);
      fetchVendorPerformance(activeRange);
      fetchClientPerformance(activeRange);
      fetchGeoBreakdown(activeRange);
      fetchLatencyStats(activeRange);
      fetchSmsStats(activeRange);
      fetchTrafficTraffic(activeRange);
      fetchDlrStats(activeRange);
      fetchRevenue(activeRange);
      fetchTpsNotifications(activeRange);
      setSelectedFailureCategory(null);
    };

    const handleTimezoneChange = () => {
      if (refreshTimeoutRef.current) clearTimeout(refreshTimeoutRef.current);
      refreshTimeoutRef.current = setTimeout(() => {
        refreshData();
      }, 150);
    };

    refreshData();
    window.addEventListener("timezoneChanged", handleTimezoneChange);
    return () => {
      if (refreshTimeoutRef.current) clearTimeout(refreshTimeoutRef.current);
      window.removeEventListener("timezoneChanged", handleTimezoneChange);
    };
  }, [activeRange, isActive]);

  useEffect(() => {
    if (!isActive) return;
    if (selectedFailureCategory) {
      fetchFailureReasonCounts(activeRange, selectedFailureCategory);
    } else {
      setFailureReasonCounts([]);
    }
  }, [activeRange, selectedFailureCategory, isActive]);

  useEffect(() => {
    if (!isActive) return;

    fetchClientSessionSummary();
    fetchOnlineVendors();
    const wsBase = import.meta.env.VITE_WS_BASE_URL;
    if (!wsBase) {
      console.error("WebSocket Error: VITE_WS_BASE_URL is missing in your .env file!");
      return;
    }

    let isMounted = true;
    let ws: WebSocket;
    let reconnectTimeout: ReturnType<typeof setTimeout>;

    let fetchTimeout: ReturnType<typeof setTimeout>;
    const debouncedFetch = () => {
      if (fetchTimeout) clearTimeout(fetchTimeout);
      fetchTimeout = setTimeout(() => {
        if (isMounted && isActiveRef.current) {
          fetchClientSessionSummary(true);
        }
      }, 500);
    };



    const connectWebSocket = () => {
      // Read the latest accessToken on every connect/reconnect so a refreshed
      // JWT is always used instead of a stale/expired token from initial mount.
      const accessToken = localStorage.getItem("accessToken") || "";
      if (!accessToken) {
        if (isMounted) {
          reconnectTimeout = setTimeout(connectWebSocket, 3000);
        }
        return;
      }
      const wsUrl = `${wsBase}/ws/status/?token=${encodeURIComponent(accessToken)}`;
      ws = new WebSocket(wsUrl);

      let wasRevoked = false;
      ws.onopen = () => {
        console.log("WebSocket connected successfully!");
      };

      ws.onerror = (error) => {
        console.error("WebSocket encountered an error. Is the backend ASGI server running?", error);
      };

      ws.onclose = (event) => {
        console.warn("WebSocket closed.", event.code, event.reason);
        if (wasRevoked || event.code === 4003) {
          handleLogout("Your session was ended by an administrator.");
          return;
        }
        if (isMounted) {
          reconnectTimeout = setTimeout(connectWebSocket, 3000);
        }
      };

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          // console.log("WebSocket Message Received:", payload); // Keep it less spammy in console too

          if (payload.action === "session_revoked") {
            wasRevoked = true;
            try {
              ws?.close();
            } catch {
              // ignore
            }
            handleLogout(payload.reason || "Your session was ended by an administrator.");
            return;
          }

          if ((payload.username && payload.status) || payload.type === "session_count_change") {
            debouncedFetch();
          }

          if (payload.action === "dashboard_metrics_update") {
            const { data } = payload;
            if (isMetricsLiveRef.current && activeRangeRef.current === "today") {
              if (data.smsStats) {
                setTotalSms(Number(data.smsStats.count).toLocaleString());
                setDeliveredCount(Number(data.smsStats.deliveredCount).toLocaleString());
                setFailedCount(Number(data.smsStats.failedCount).toLocaleString());
                setUndeliveredCount(Number(data.smsStats.undeliveredCount || 0).toLocaleString());
                setRejectedCount(Number(data.smsStats.rejectedCount || 0).toLocaleString());
                setDeliveryRate(`${data.smsStats.deliveryRate}%`);
                setIsStatsLoading(false);
              }
              if (data.trafficData) {
                setTrafficData(data.trafficData);
                setIsTrafficLoading(false);
              }
              if (data.dlrStats) {
                setDlrData([
                  { name: "Delivered", value: data.dlrStats.deliveredPercent || 0, color: DLR_COLORS.Delivered },
                  { name: "Failed", value: data.dlrStats.failedPercent || 0, color: DLR_COLORS.Failed },
                  { name: "Undelivered", value: data.dlrStats.undeliveredPercent || 0, color: DLR_COLORS.Undelivered },
                  { name: "Pending", value: data.dlrStats.pendingPercent || 0, color: DLR_COLORS.Pending },
                  { name: "Rejected", value: data.dlrStats.rejectedPercent || 0, color: DLR_COLORS.Rejected },
                ]);
                setIsDlrLoading(false);
              }
              if (data.onlineClients !== undefined) {
                setOnlineClients(data.onlineClients);
              }
              if (data.onlineVendors !== undefined) {
                setOnlineVendors(data.onlineVendors);
              }
              if (data.revenue) {
                setRevenue(data.revenue);
              }
            }

            if (isAnalyticsLiveRef.current && activeRangeRef.current === "today") {
              if (data.failureBreakdown) {
                setFailureBreakdown(data.failureBreakdown);
                setIsFailureLoading(false);
              }
              if (data.vendorPerformance) {
                setVendorPerformance(data.vendorPerformance);
                setIsVendorLoading(false);
              }
              if (data.clientPerformance) {
                setClientPerformance(data.clientPerformance);
                setIsClientLoading(false);
              }
              if (data.geoBreakdown) {
                setGeoBreakdown(data.geoBreakdown);
                setIsGeoLoading(false);
              }
              if (data.latencyStats) {
                setLatencyStats(data.latencyStats);
                setIsLatencyLoading(false);
              }
            }
          }

          if (payload.action === "new_notification" && payload.notification) {
            console.log("Got a live notification:", payload.notification);
            const notif = payload.notification;
            if (!notif.title || notif.title === "Client TPS Throttled") {
              setTpsNotifications((prev) => [
                notif,
                ...prev.filter((item) => item.id !== notif.id),
              ]);
            }
          }
        } catch (err) {
          console.error("WebSocket parse error in Dashboard", err);
        }
      };
    };

    connectWebSocket();

    let wsDashboard: WebSocket | null = null;
    let reconnectDashboardTimeout: ReturnType<typeof setTimeout>;

    const connectDashboardWebSocket = () => {
      const accessToken = localStorage.getItem("accessToken") || "";
      if (!accessToken) {
        if (isMounted) {
          reconnectDashboardTimeout = setTimeout(connectDashboardWebSocket, 3000);
        }
        return;
      }
      const wsDashboardUrl = `${wsBase}/ws/dashboard/?token=${encodeURIComponent(accessToken)}`;
      wsDashboard = new WebSocket(wsDashboardUrl);
      let wasDashRevoked = false;

      wsDashboard.onopen = () => {
        console.log("Dashboard WebSocket connected successfully!");
      };

      wsDashboard.onerror = (error) => {
        console.error("Dashboard WebSocket error:", error);
      };

      wsDashboard.onclose = (event) => {
        console.warn("Dashboard WebSocket closed.", event.code, event.reason);
        if (wasDashRevoked || event.code === 4003) {
          handleLogout("Your session was ended by an administrator.");
          return;
        }
        if (isMounted) {
          reconnectDashboardTimeout = setTimeout(connectDashboardWebSocket, 3000);
        }
      };

      wsDashboard.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.action === "session_revoked") {
            wasDashRevoked = true;
            try {
              wsDashboard?.close();
            } catch {
              // ignore
            }
            handleLogout(data.reason || "Your session was ended by an administrator.");
            return;
          }
          if (data.action === "new_notification" && data.notification) {
            console.log("Got a live notification:", data.notification);
            const notif = data.notification;
            if (!notif.title || notif.title === "Client TPS Throttled") {
              setTpsNotifications((prev) => [
                notif,
                ...prev.filter((item) => item.id !== notif.id),
              ]);
            }
          }
        } catch (err) {
          console.error("Dashboard WebSocket parse error", err);
        }
      };
    };

    connectDashboardWebSocket();



    return () => {
      isMounted = false;
      if (fetchTimeout) clearTimeout(fetchTimeout);
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
      if (reconnectDashboardTimeout) clearTimeout(reconnectDashboardTimeout);
      if (ws) ws.close();
      if (wsDashboard) wsDashboard.close();
    };
  }, [isActive]);

  // ─── Helpers ─────────────────────────────────────────────────────────────────
  const formatLatency = (seconds: number | null | undefined) => {
    if (seconds === null || seconds === undefined) return "-";
    if (seconds < 1) return `${Math.round(seconds * 1000)}ms`;
    if (seconds < 60) return `${seconds.toFixed(1)}s`;
    return `${Math.floor(seconds / 60)}m ${Math.round(seconds % 60)}s`;
  };

  const activeRangeLabel = RANGE_OPTIONS.find((r) => r.key === activeRange)?.label ?? "";

  const firstItem = trafficData[0] as any;
  const xAxisKey = firstItem && ("date" in firstItem) ? "date" : firstItem && ("day" in firstItem) ? "day" : "hour";
  const isHourly = (activeRange === "today" || activeRange === "yesterday") && xAxisKey === "hour";

  const formatXAxisTick = (value: any) => {
    if (isHourly) return `${value}:00`;
    if (!value) return "";
    const str = String(value).trim();

    if (["5m", "15m", "1h", "2h", "4h"].includes(activeRange)) {
      const timeMatch = str.match(/\b(\d{2}:\d{2})\b/);
      if (timeMatch) return timeMatch[1];

      const d = new Date(str.includes(" ") ? str.replace(" ", "T") : str);
      if (!isNaN(d.getTime())) {
        return d.toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
          timeZone: getAppTimezone(),
        });
      }
      return str;
    }

    if (activeRange === "365d" || activeRange === "all") {
      const d = new Date(str.includes(" ") ? str.replace(" ", "T") : str);
      if (!isNaN(d.getTime())) {
        return d.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: getAppTimezone() });
      }
      return str;
    }

    const d = new Date(str.includes(" ") ? str.replace(" ", "T") : str);
    if (!isNaN(d.getTime())) {
      return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: getAppTimezone() });
    }
    return str;
  };

  const formatTooltipLabel = (value: any) => {
    if (isHourly) return `${activeRange === "yesterday" ? "Yesterday" : "Today"}, ${value}:00`;
    if (!value) return "";
    const str = String(value).trim();
    const d = new Date(str.includes(" ") ? str.replace(" ", "T") : str);
    if (isNaN(d.getTime())) return str;

    if (
      ["5m", "15m", "1h", "2h", "4h"].includes(activeRange) ||
      (["3d", "7d"].includes(activeRange) && !!customTicks)
    ) {
      return d.toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: getAppTimezone(),
      });
    }
    return d.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: getAppTimezone(),
    });
  };

  // ─── Custom ticks (one label per day for 3d/7d with hourly data; one per month for 365d/all) ───
  const customTicks = React.useMemo(() => {
    if (!trafficData || trafficData.length === 0) return undefined;

    if (activeRange === "365d" || activeRange === "all") {
      const seen = new Set<string>();
      const ticks: string[] = [];
      for (const item of trafficData as any[]) {
        const raw = item[xAxisKey];
        if (!raw) continue;
        const d = new Date(raw);
        if (isNaN(d.getTime())) continue;
        const key = activeRange === "all"
          ? `${d.getFullYear()}-${Math.floor(d.getMonth() / 6)}`
          : `${d.getFullYear()}-${d.getMonth()}`;
        if (!seen.has(key)) {
          seen.add(key);
          ticks.push(raw);
        }
      }
      return ticks;
    }

    if (activeRange === "3d" || activeRange === "7d") {
      const seen = new Set<string>();
      const ticks: string[] = [];
      for (const item of trafficData as any[]) {
        const raw = item[xAxisKey];
        if (!raw) continue;
        const d = new Date(raw);
        if (isNaN(d.getTime())) continue;
        const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
        if (!seen.has(key)) {
          seen.add(key);
          ticks.push(raw);
        }
      }
      // If there are multiple points per day (e.g. hourly data points in 3d or 7d),
      // only show one tick per day to prevent overlapping repeated date labels.
      if (ticks.length > 0 && ticks.length < trafficData.length) {
        return ticks;
      }
      return undefined;
    }

    return undefined;
  }, [trafficData, xAxisKey, activeRange]);

  let tickInterval: any = "preserveStartEnd";
  let chartMinWidth = "100%";
  let needsScroll = false;

  if (customTicks) {
    tickInterval = 0;
  } else if (activeRange === "today" || activeRange === "yesterday") {
    tickInterval = 3;
  } else if (activeRange === "30d") {
    tickInterval = 0;
    chartMinWidth = "1800px";
    needsScroll = true;
  } else if (activeRange === "90d") {
    tickInterval = 0;
    chartMinWidth = "4500px";
    needsScroll = true;
  } else if (activeRange === "365d" || activeRange === "all") {
    tickInterval = 0;
    chartMinWidth = "1800px";
    needsScroll = true;
  }

  useEffect(() => {
    if (needsScroll && trafficScrollRef.current) {
      const el = trafficScrollRef.current;
      const scrollToRight = (): void => {
        if (el) {
          el.scrollLeft = el.scrollWidth;
        }
      };
      scrollToRight();
      const id = requestAnimationFrame(scrollToRight);
      const timer = setTimeout(scrollToRight, 120);
      return () => {
        cancelAnimationFrame(id);
        clearTimeout(timer);
      };
    }
  }, [trafficData, needsScroll, isTrafficLoading, activeRange]);

  const renderTrafficTick = (props: any) => {
    const { x, y, payload } = props;
    let fill = isDark ? "#9ca3af" : "#6b7280";

    if (activeRange === "90d" && payload?.value) {
      const d = new Date(payload.value);
      const start = new Date((trafficData[0] as any)?.[xAxisKey] ?? payload.value);
      if (!isNaN(d.getTime()) && !isNaN(start.getTime())) {
        const monthDiff =
          (d.getFullYear() - start.getFullYear()) * 12 + (d.getMonth() - start.getMonth());
        fill = monthDiff % 2 === 1 ? "var(--color-primary)" : (isDark ? "#9ca3af" : "#6b7280");
      }
    }

    return (
      <text x={x} y={y + 10} textAnchor="middle" fontSize={11} fill={fill}>
        {formatXAxisTick(payload.value)}
      </text>
    );
  };

  // ─── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className="container mx-auto pb-6">
      {/* Header */}
      <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-text-primary dark:text-white">
            Dashboard Overview
          </h1>
          <p className="text-xs text-text-secondary dark:text-gray-400 mt-0.5">
            Live system metrics and SMS traffic analytics.{" "}
            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-primary/10 text-primary">
              {activeRangeLabel}
            </span>
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <ToggleSwitch
            label="Auto-Refresh Metrics"
            checked={isMetricsLive}
            onChange={setIsMetricsLive}
          />

          {/* Range dropdown */}
          <div className="relative" ref={rangeDropdownRef}>
            <button
              onClick={() => setRangeOpen((o) => !o)}
              className="h-[34px] flex items-center gap-1.5 px-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-lg text-xs sm:text-sm font-medium text-text-primary dark:text-white shadow-sm hover:border-primary hover:text-primary transition-colors"
            >
              <Calendar size={14} className="text-primary" />
              {activeRangeLabel}
              <ChevronDown
                size={14}
                className={`transition-transform ${rangeOpen ? "rotate-180" : ""}`}
              />
            </button>
            {rangeOpen && (
              <div className="absolute right-0 mt-1 w-40 max-h-80 overflow-y-auto bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-lg shadow-lg z-50">
                {RANGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    onClick={() => { setActiveRange(opt.key); setRangeOpen(false); }}
                    className={`w-full text-left px-3 py-1.5 text-xs sm:text-sm transition-colors ${activeRange === opt.key
                      ? "bg-primary/10 text-primary font-medium"
                      : "text-text-secondary dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
                      }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 1: KPI Cards — SMS stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-2.5 sm:gap-3 mb-2.5 sm:mb-3">
        <StatCard
          title="Total SMS"
          value={isStatsLoading ? "…" : totalSms}
          icon={<MessageSquare size={21} />}
        />
        <StatCard
          title="Delivered"
          value={isStatsLoading ? "…" : deliveredCount}
          icon={<Activity size={21} />}
        />
        <StatCard
          title="Failed/Expire/Uncertain"
          value={isStatsLoading ? "…" : failedCount}
          icon={<XCircle size={21} />}
        />
        <StatCard
          title="Undelivered"
          value={isStatsLoading ? "…" : undeliveredCount}
          icon={<XCircle size={21} />}
        />
        <StatCard
          title="Rejected"
          value={isStatsLoading ? "…" : rejectedCount}
          icon={<AlertTriangle size={21} />}
        />
        <StatCard
          title="Delivery Rate"
          value={isStatsLoading ? "…" : deliveryRate}
          icon={<Activity size={21} />}
        />
      </div>

      {/* Row 2: KPI Cards — Connectivity */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 sm:gap-3 mb-2.5 sm:mb-3">
        <StatCard
          title="Active Client Sessions"
          value={activeSessionsCount}
          icon={<Monitor size={21} />}
        />
        <StatCard
          title="Online Clients"
          value={onlineClients}
          icon={<Users size={21} />}
        />
        <StatCard
          title="Online Vendors"
          value={onlineVendors}
          icon={<Server size={21} />}
        />
      </div>

      {/* Row 3: Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5 sm:gap-3 mb-2.5 sm:mb-3">
        {/* Traffic Volume */}
        <div className="lg:col-span-2 bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-3.5 sm:p-4 shadow-sm flex flex-col">
          <h3 className="text-sm sm:text-base font-semibold text-text-primary dark:text-white mb-2.5">
            Traffic Volume ({activeRangeLabel})
          </h3>
          <div className="h-[210px] sm:h-[220px] w-full overflow-hidden">
            {isTrafficLoading ? (
              <div className="h-full flex items-center justify-center text-xs sm:text-sm text-text-secondary dark:text-gray-500">
                Loading traffic data…
              </div>
            ) : trafficData.length > 0 ? (
              <div className="h-full w-full flex">
                {needsScroll && (
                  <div className="h-full flex-shrink-0" style={{ width: 44 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={trafficData} margin={{ top: 10, right: 0, left: 0, bottom: 0 }}>
                        <YAxis
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: isDark ? "#9ca3af" : "#6b7280", fontSize: 11 }}
                          dx={-10}
                          allowDecimals={false}
                          domain={[0, "auto"]}
                        />
                        <Area
                          type="monotone"
                          dataKey="count"
                          stroke="none"
                          fill="none"
                          isAnimationActive={false}
                          legendType="none"
                          tooltipType="none"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
                <div ref={trafficScrollRef} className={`h-full flex-1 min-w-0 ${needsScroll ? "overflow-x-auto overflow-y-hidden custom-scrollbar pb-2" : ""}`}>
                  <div style={{ height: "100%", width: chartMinWidth }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={trafficData}
                        margin={{ top: 10, right: 30, left: needsScroll ? 16 : 0, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient id="colorVolume" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="var(--color-primary)" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="var(--color-primary)" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid
                          strokeDasharray="3 3"
                          vertical={false}
                          stroke={isDark ? "#374151" : "#f3f4f6"}
                        />
                        <XAxis
                          dataKey={xAxisKey}
                          axisLine={false}
                          tickLine={false}
                          tick={renderTrafficTick}
                          dy={10}
                          interval={tickInterval}
                          minTickGap={activeRange === "365d" || activeRange === "all" ? 60 : 45}
                          ticks={customTicks}
                          tickFormatter={formatXAxisTick}
                        />
                        {!needsScroll && (
                          <YAxis
                            axisLine={false}
                            tickLine={false}
                            tick={{ fill: isDark ? "#9ca3af" : "#6b7280", fontSize: 11 }}
                            dx={-10}
                            allowDecimals={false}
                            domain={[0, "auto"]}
                          />
                        )}
                        <Tooltip
                          contentStyle={{
                            backgroundColor: isDark ? "#1f2937" : "#fff",
                            borderColor: isDark ? "#374151" : "#e5e7eb",
                            borderRadius: "0.5rem",
                            color: isDark ? "#f3f4f6" : "#111827",
                          }}
                          labelStyle={{
                            color: isDark ? "#f9fafb" : "#111827",
                            fontWeight: 600,
                            marginBottom: 2,
                          }}
                          itemStyle={{ color: "var(--color-primary)", fontWeight: 600 }}
                          labelFormatter={formatTooltipLabel}
                        />
                        <Area
                          type="monotone"
                          dataKey="count"
                          stroke="var(--color-primary)"
                          strokeWidth={3}
                          fillOpacity={1}
                          fill="url(#colorVolume)"
                          activeDot={{ r: 6, strokeWidth: 0 }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            ) : (
              <div className="h-full flex items-center justify-center text-xs sm:text-sm text-text-secondary dark:text-gray-500">
                No traffic data available.
              </div>
            )}
          </div>
        </div>

        {/* DLR Breakdown */}
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-3.5 sm:p-4 shadow-sm flex flex-col">
          <h3 className="text-sm sm:text-base font-semibold text-text-primary dark:text-white mb-2.5">
            DLR Breakdown ({activeRangeLabel})
          </h3>
          <div className="h-[210px] sm:h-[220px] w-full flex-1">
            {isDlrLoading ? (
              <div className="h-full flex items-center justify-center text-xs sm:text-sm text-text-secondary dark:text-gray-500">
                Loading DLR data…
              </div>
            ) : dlrData.some(d => d.value > 0) ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={dlrData}
                    cx="50%"
                    cy="44%"
                    innerRadius={45}
                    outerRadius={68}
                    paddingAngle={2}
                    dataKey="value"
                    stroke="none"
                  >
                    {dlrData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? "#1f2937" : "#fff",
                      borderColor: isDark ? "#374151" : "#e5e7eb",
                      borderRadius: "0.5rem",
                      color: isDark ? "#f3f4f6" : "#111827",
                    }}
                    labelStyle={{
                      color: isDark ? "#f9fafb" : "#111827",
                      fontWeight: 600,
                    }}
                    itemStyle={{
                      color: isDark ? "#f3f4f6" : "#111827",
                      fontWeight: 600,
                    }}
                    formatter={(value) => `${value}%`}
                  />
                  <Legend
                    verticalAlign="bottom"
                    content={() => {
                      const delivered = dlrData.find((d) => d.name === "Delivered") || { name: "Delivered", value: 0, color: DLR_COLORS.Delivered };
                      const failed = dlrData.find((d) => d.name === "Failed") || { name: "Failed", value: 0, color: DLR_COLORS.Failed };
                      const undelivered = dlrData.find((d) => d.name === "Undelivered") || { name: "Undelivered", value: 0, color: DLR_COLORS.Undelivered };
                      const pending = dlrData.find((d) => d.name === "Pending") || { name: "Pending", value: 0, color: DLR_COLORS.Pending };
                      const rejected = dlrData.find((d) => d.name === "Rejected") || { name: "Rejected", value: 0, color: DLR_COLORS.Rejected };

                      const renderLegendItem = (item: { name: string; value: number; color: string }) => (
                        <div key={item.name} className="inline-flex items-center gap-1 text-xs text-text-secondary dark:text-gray-300 shrink-0 whitespace-nowrap">
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                          <span>{item.name}</span>
                          <span className="font-medium text-text-primary dark:text-white">({item.value}%)</span>
                        </div>
                      );

                      return (
                        <div className="flex flex-col items-center justify-center gap-1 pt-1 w-full select-none">
                          <div className="flex items-center justify-center flex-nowrap gap-2 sm:gap-3.5 max-w-full">
                            {renderLegendItem(delivered)}
                            {renderLegendItem(failed)}
                            {renderLegendItem(undelivered)}
                          </div>
                          <div className="flex items-center justify-center flex-nowrap gap-2 sm:gap-3.5 max-w-full">
                            {renderLegendItem(pending)}
                            {renderLegendItem(rejected)}
                          </div>
                        </div>
                      );
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs sm:text-sm text-text-secondary dark:text-gray-500">
                No DLR data available.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 4: Revenue Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 mb-2.5 sm:mb-3">
        <StatCard
          title="Total Revenue"
          value={
            revenue && revenue.total_revenue != null && !isNaN(Number(revenue.total_revenue))
              ? `${revenue.currencySymbol || "$"}${Number(revenue.total_revenue).toFixed(4)}`
              : "-"
          }
          icon={<Banknote size={21} />}
        />
        <StatCard
          title="Total Cost"
          value={
            revenue && revenue.total_cost != null && !isNaN(Number(revenue.total_cost))
              ? `${revenue.currencySymbol || "$"}${Number(revenue.total_cost).toFixed(4)}`
              : "-"
          }
          icon={<Banknote size={21} />}
        />
        <StatCard
          title="Gross Margin"
          value={
            revenue && revenue.gross_margin != null && !isNaN(Number(revenue.gross_margin))
              ? `${revenue.currencySymbol || "$"}${Number(revenue.gross_margin).toFixed(4)}`
              : "-"
          }
          icon={<TrendingUp size={21} />}
        />
        <StatCard
          title="Margin %"
          value={
            revenue && revenue.margin_pct != null && !isNaN(Number(revenue.margin_pct))
              ? `${Number(revenue.margin_pct).toFixed(2)}%`
              : "-"
          }
          icon={<Activity size={21} />}
        />
      </div>

      {/* Analytics Toggle */}
      <div className="flex justify-end mb-2 sm:mb-2.5">
        <ToggleSwitch
          label="Auto-Refresh Analytics"
          checked={isAnalyticsLive}
          onChange={setIsAnalyticsLive}
        />
      </div>

      {/* Performance Section: Vendor & Route Performance, Client Performance, Geographic Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-2.5 sm:gap-3 mb-2.5 sm:mb-3">
        {/* Vendor & Route Performance */}
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden flex flex-col">
          <div className="px-3.5 py-2.5 border-b border-gray-100 dark:border-gray-700">
            <h3 className="text-sm sm:text-base font-semibold text-text-primary dark:text-white flex items-center gap-1.5">
              <Server size={16} className="text-primary" />
              Vendor & Route Performance
            </h3>
          </div>
          <DataTable
            embedded={true}
            fillHeight={true}
            compactColumns={true}
            hideTopBar={true}
            density="compact"
            tableMaxHeight={240}
            storageKey="dashboard_vendor_performance_v2"
            headers={["Vendor", "Route", "Total", "Delivery Rate", "Avg Latency", "Peak TPS", "Peak Load"]}
            data={sortedVendorPerformance}
            isLoading={isVendorLoading}
            defaultColumnWidths={{ Route: 160 }}
            onSort={(colIdx) => setVendorSort((prev) => toggleTableSort(prev, colIdx))}
            sortColumnIndex={vendorSort?.columnIndex ?? null}
            sortDirection={vendorSort?.direction ?? null}
            renderRow={(v, i) => (
              <tr
                key={`${v.vendor}-${v.route}-${i}`}
                className="border-b border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
              >
                <td className="px-3 py-2 text-xs font-medium text-text-primary dark:text-white text-left" title={v.vendor}>
                  {v.vendor}
                </td>
                <td className="px-3 py-2 text-xs text-text-secondary dark:text-gray-300 text-left" title={v.route}>
                  {v.route}
                </td>
                <td className="px-3 py-2 text-xs text-text-secondary dark:text-gray-300 text-center tabular-nums">
                  {v.total.toLocaleString()}
                </td>
                <td className="px-3 py-2 text-xs text-text-secondary dark:text-gray-300 text-center tabular-nums">
                  {v.deliveryRate}%
                </td>
                <td className="px-3 py-2 text-xs text-text-secondary dark:text-gray-300 text-center tabular-nums">
                  {formatLatency(v.avgLatencySeconds)}
                </td>
                <td className="px-3 py-2 text-xs font-medium text-primary text-center tabular-nums">
                  {v.peakTps != null ? Number(v.peakTps).toFixed(2) : "-"}
                </td>
                <td className="px-3 py-2 text-xs text-text-secondary dark:text-gray-300 text-center tabular-nums">
                  {v.peakLoad != null ? `${Number(v.peakLoad).toFixed(1)}%` : "-"}
                </td>
              </tr>
            )}
          />
        </div>

        {/* Client Performance */}
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden flex flex-col">
          <div className="px-3.5 py-2.5 border-b border-gray-100 dark:border-gray-700">
            <h3 className="text-sm sm:text-base font-semibold text-text-primary dark:text-white flex items-center gap-1.5">
              <Users size={16} className="text-primary" />
              Client Performance
            </h3>
          </div>
          <DataTable
            embedded={true}
            fillHeight={true}
            compactColumns={true}
            hideTopBar={true}
            density="compact"
            tableMaxHeight={240}
            storageKey="dashboard_client_performance_v2"
            headers={["Client", "Total", "Delivery Rate", "Avg Latency", "Peak TPS", "Peak Load"]}
            data={sortedClientPerformance}
            isLoading={isClientLoading}
            onSort={(colIdx) => setClientSort((prev) => toggleTableSort(prev, colIdx))}
            sortColumnIndex={clientSort?.columnIndex ?? null}
            sortDirection={clientSort?.direction ?? null}
            renderRow={(c, i) => (
              <tr
                key={`${c.client}-${i}`}
                className="border-b border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
              >
                <td className="px-3 py-2 text-xs font-medium text-text-primary dark:text-white text-left" title={c.client}>
                  {c.client}
                </td>
                <td className="px-3 py-2 text-xs text-text-secondary dark:text-gray-300 text-center tabular-nums">
                  {c.total.toLocaleString()}
                </td>
                <td className="px-3 py-2 text-xs text-text-secondary dark:text-gray-300 text-center tabular-nums">
                  {c.deliveryRate}%
                </td>
                <td className="px-3 py-2 text-xs text-text-secondary dark:text-gray-300 text-center tabular-nums">
                  {formatLatency(c.avgLatencySeconds)}
                </td>
                <td className="px-3 py-2 text-xs font-medium text-primary text-center tabular-nums">
                  {c.peakTps != null ? Number(c.peakTps).toFixed(2) : "-"}
                </td>
                <td className="px-3 py-2 text-xs text-text-secondary dark:text-gray-300 text-center tabular-nums">
                  {c.peakLoad != null ? `${Number(c.peakLoad).toFixed(1)}%` : "-"}
                </td>
              </tr>
            )}
          />
        </div>

        {/* Geographic Breakdown */}
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden flex flex-col">
          <div className="px-3.5 py-2.5 border-b border-gray-100 dark:border-gray-700">
            <h3 className="text-sm sm:text-base font-semibold text-text-primary dark:text-white flex items-center gap-1.5">
              <Globe size={16} className="text-primary" />
              Geographic Breakdown
            </h3>
          </div>
          <DataTable
            embedded={true}
            fillHeight={true}
            compactColumns={true}
            hideTopBar={true}
            density="compact"
            tableMaxHeight={240}
            storageKey="dashboard_geo_breakdown_v1"
            headers={["Country", "Total", "Delivery Rate"]}
            data={sortedGeoBreakdown}
            isLoading={isGeoLoading}
            onSort={(colIdx) => setGeoSort((prev) => toggleTableSort(prev, colIdx))}
            sortColumnIndex={geoSort?.columnIndex ?? null}
            sortDirection={geoSort?.direction ?? null}
            renderRow={(g, i) => (
              <tr
                key={`${g.iso2}-${i}`}
                className="border-b border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
              >
                <td className="px-3 py-2 text-xs font-medium text-text-primary dark:text-white text-left" title={g.country}>
                  <div className="flex items-center gap-1.5 min-w-0">
                    {g.iso2 && <CountryFlag iso2={g.iso2} />}
                    <span className="truncate">{g.country}</span>
                  </div>
                </td>
                <td className="px-3 py-2 text-xs text-text-secondary dark:text-gray-300 text-center tabular-nums">
                  {g.total.toLocaleString()}
                </td>
                <td className="px-3 py-2 text-xs text-text-secondary dark:text-gray-300 text-center tabular-nums">
                  {g.deliveryRate}%
                </td>
              </tr>
            )}
          />
        </div>
      </div>

      {/* Row: Failure Breakdown + (Latency & SLA / Client TPS Throttled) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5 sm:gap-3 mb-2.5 sm:mb-3">
        <div className="lg:col-span-2 bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-3.5 sm:p-4 shadow-sm">
          <h3 className="text-sm sm:text-base font-semibold text-text-primary dark:text-white mb-2.5 flex items-center gap-1.5">
            <AlertTriangle size={16} className="text-primary" />
            Failure Breakdown ({activeRangeLabel})
          </h3>
          <div
            className="w-full"
            style={{
              height:
                !isFailureLoading && failureBreakdown.length > 0
                  ? Math.max(210, failureBreakdown.length * 40 + 36)
                  : 210,
            }}
          >
            {isFailureLoading ? (
              <div className="h-full flex items-center justify-center text-xs sm:text-sm text-text-secondary dark:text-gray-500">
                Loading failure data…
              </div>
            ) : failureBreakdown.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%" style={{ outline: 'none' }}>
                <BarChart
                  data={failureBreakdown}
                  layout="vertical"
                  margin={{ top: 5, right: 15, left: 5, bottom: 0 }}
                  style={{ outline: "none" }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    horizontal={false}
                    stroke={isDark ? "#374151" : "#f3f4f6"}
                  />
                  <XAxis
                    type="number"
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                    tick={{ fill: isDark ? "#9ca3af" : "#6b7280", fontSize: 11 }}
                  />
                  <YAxis
                    type="category"
                    dataKey="category"
                    axisLine={false}
                    tickLine={false}
                    width={130}
                    tick={{ fill: isDark ? "#9ca3af" : "#6b7280", fontSize: 11 }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? "#1f2937" : "#fff",
                      borderColor: isDark ? "#374151" : "#e5e7eb",
                      borderRadius: "0.5rem",
                      color: isDark ? "#f3f4f6" : "#111827",
                    }}
                    labelStyle={{
                      color: isDark ? "#f9fafb" : "#111827",
                      fontWeight: 600,
                      marginBottom: 2,
                    }}
                    itemStyle={{
                      color: "var(--color-primary)",
                      fontWeight: 600,
                    }}
                    cursor={{ fill: isDark ? "#37415133" : "#f3f4f633" }}
                  />
                  <Bar
                    dataKey="count"
                    barSize={24}
                    radius={[0, 4, 4, 0]}
                    minPointSize={5}
                    onClick={(data: any) => {
                      if (data && data.category) {
                        setSelectedFailureCategory(data.category);
                      }
                    }}
                    cursor="pointer"
                  >
                    {failureBreakdown.map((entry, index) => {
                      const isSelected = entry.category === selectedFailureCategory;
                      return (
                        <Cell
                          key={`cell-${index}`}
                          fill={isSelected ? "var(--color-primary)" : (isDark ? "#4ade8080" : "#86efac")}
                          className={isSelected ? "selected-bar-animate" : ""}
                          style={{ outline: "none" }}
                        />
                      );
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs sm:text-sm text-text-secondary dark:text-gray-500">
                No failures recorded for this range.
              </div>
            )}
          </div>
        </div>

        {/* Latency & SLA (half) + Client TPS Throttled (half) */}
        <div className="flex flex-col gap-2.5 sm:gap-3">
          {/* Latency & SLA */}
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-3 sm:p-3.5 shadow-sm">
            <h3 className="text-xs sm:text-sm font-semibold text-text-primary dark:text-white mb-2 flex items-center gap-1.5">
              <Clock size={15} className="text-primary" />
              Latency & SLA ({activeRangeLabel})
            </h3>
            <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
              <div>
                <p className="text-xs text-text-secondary dark:text-gray-400 mb-0.5">Avg Latency</p>
                <p className="text-base sm:text-lg font-bold text-text-primary dark:text-white">
                  {isLatencyLoading ? "…" : formatLatency(latencyStats?.avgLatencySeconds)}
                </p>
              </div>
              <div>
                <p className="text-xs text-text-secondary dark:text-gray-400 mb-0.5">P95 Latency</p>
                <p className="text-base sm:text-lg font-bold text-text-primary dark:text-white">
                  {isLatencyLoading ? "…" : formatLatency(latencyStats?.p95LatencySeconds)}
                </p>
              </div>
              <div>
                <p className="text-xs text-text-secondary dark:text-gray-400 mb-0.5">P50 Latency</p>
                <p className="text-base sm:text-lg font-bold text-text-primary dark:text-white">
                  {isLatencyLoading ? "…" : formatLatency(latencyStats?.p50LatencySeconds)}
                </p>
              </div>
              <div>
                <p className="text-xs text-text-secondary dark:text-gray-400 mb-0.5">
                  Stuck &gt;{latencyStats?.stuckThresholdMinutes ?? 5}m
                </p>
                <p
                  className={`text-base sm:text-lg font-bold ${(latencyStats?.stuckCount ?? 0) > 0
                    ? "text-red-600 dark:text-red-400"
                    : "text-text-primary dark:text-white"
                    }`}
                >
                  {isLatencyLoading ? "…" : latencyStats?.stuckCount ?? 0}
                </p>
              </div>
            </div>
          </div>

          {/* Client TPS Throttled Notifications */}
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden flex flex-col flex-1 min-h-0">
            <div className="flex items-center justify-between px-3 py-2 border-b border-gray-100 dark:border-gray-700">
              <div className="flex items-center gap-2">
                <h3 className="text-xs sm:text-sm font-semibold text-text-primary dark:text-white flex items-center gap-1.5">
                  <Zap size={15} className="text-primary" />
                  Client TPS Throttled
                </h3>
                {tpsNotifications.length > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-xs font-bold text-white bg-primary rounded-full">
                    {tpsNotifications.length}
                  </span>
                )}
              </div>
            </div>

            <div className="p-2 sm:p-2.5 flex-1 overflow-y-auto space-y-1.5 max-h-[140px] custom-scrollbar">
              {isTpsLoading && tpsNotifications.length === 0 ? (
                <p className="text-xs sm:text-sm text-text-secondary dark:text-gray-400 text-center py-4">
                  Loading TPS alerts…
                </p>
              ) : tpsNotifications.length > 0 ? (
                tpsNotifications.map((n, i) => {
                  const { clientName, message } = parseTpsDescription(n.description);
                  return (
                    <div
                      key={n.id || i}
                      className="p-2 rounded-lg bg-gray-50/80 dark:bg-gray-700/40 border border-gray-100 dark:border-gray-700/60 hover:bg-gray-100/70 dark:hover:bg-gray-700/60 transition-all flex items-start gap-2"
                    >
                      <div className="shrink-0 mt-0.5">
                        <div className="bg-primary/10 dark:bg-primary/20 text-primary p-1 rounded">
                          <AlertTriangle size={12} />
                        </div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-text-secondary dark:text-gray-300 leading-snug">
                          {clientName ? (
                            <>
                              <span className="font-semibold text-text-primary dark:text-white">
                                '{clientName}'
                              </span>{" "}
                              <span>{message}</span>
                            </>
                          ) : (
                            n.description
                          )}
                        </p>

                        {n.createdAt && (
                          <div className="mt-1 flex items-center text-xs text-text-secondary dark:text-gray-400 tabular-nums">
                            <Clock size={10} className="mr-1 shrink-0 opacity-70" />
                            <span>{formatDateTime(n.createdAt)}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="text-xs sm:text-sm text-text-secondary dark:text-gray-400 text-center py-4">
                  No TPS throttled alerts.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Detailed Error Messages (Raw) */}
      {selectedFailureCategory && (
        <div className="mb-2.5 sm:mb-3">
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-gray-100 dark:border-gray-700 flex justify-between items-center">
              <h3 className="text-sm sm:text-base font-semibold text-text-primary dark:text-white flex items-center gap-1.5">
                <AlertTriangle size={16} className="text-primary" />
                Detailed Error "{selectedFailureCategory}" ({activeRangeLabel})
              </h3>
              <Button variant="secondary" size="sm" onClick={() => setSelectedFailureCategory(null)}>
                Close Details
              </Button>
            </div>
            <div className="overflow-x-auto custom-scrollbar max-h-[220px]">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 bg-gray-50 dark:bg-gray-800">
                  <tr className="border-b border-gray-100 dark:border-gray-700">
                    <th className="px-3 py-2 text-xs font-semibold text-text-secondary dark:text-gray-400 uppercase tracking-wider">Error Reason</th>
                    <th className="px-3 py-2 text-xs font-semibold text-text-secondary dark:text-gray-400 uppercase tracking-wider w-32 text-right">Count</th>
                  </tr>
                </thead>
                <tbody>
                  {isFailureReasonCountsLoading ? (
                    <tr>
                      <td colSpan={2} className="py-6 text-center text-xs text-text-secondary dark:text-gray-500">
                        Loading error details…
                      </td>
                    </tr>
                  ) : failureReasonCounts.length > 0 ? (
                    failureReasonCounts.map((f, i) => (
                      <tr
                        key={i}
                        className="border-b border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
                      >
                        <td className="px-3 py-1.5 text-xs text-text-secondary dark:text-gray-300 break-words whitespace-normal">
                          {f.failure_reason || "Unknown"}
                        </td>
                        <td className="px-3 py-1.5 text-xs font-medium text-text-primary dark:text-white text-right">
                          {f.count.toLocaleString()}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={2} className="py-6 text-center text-xs text-text-secondary dark:text-gray-500">
                        No errors recorded for this range.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Live Client Sessions */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden mb-2.5 sm:mb-3">
        <div className="flex justify-between items-center px-3.5 py-2.5 border-b border-gray-100 dark:border-gray-700">
          <h3 className="text-sm sm:text-base font-semibold text-text-primary dark:text-white flex items-center gap-1.5">
            <Radio size={16} className="text-primary" />
            Live Client Sessions
          </h3>
          {clientSessionPath && (
            <NavLink to={clientSessionPath}>
              <Button variant="secondary" size="sm" rightIcon={<ArrowRight size={14} />}>
                View Details
              </Button>
            </NavLink>
          )}
        </div>
        <div className="overflow-y-auto custom-scrollbar max-h-[220px]">
          {isLiveSessionsLoading ? (
            <p className="text-xs sm:text-sm text-text-secondary dark:text-gray-400 text-center py-6">
              Loading sessions…
            </p>
          ) : liveSessions.length > 0 ? (
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-white dark:bg-gray-800">
                <tr className="border-b border-gray-100 dark:border-gray-700">
                  <th className="px-3 py-2 text-xs font-semibold text-text-secondary dark:text-gray-400 uppercase tracking-wider">System ID</th>
                  <th className="px-3 py-2 text-xs font-semibold text-text-secondary dark:text-gray-400 uppercase tracking-wider">Username</th>
                  <th className="px-3 py-2 text-xs font-semibold text-text-secondary dark:text-gray-400 uppercase tracking-wider">Company</th>
                  <th className="px-3 py-2 text-xs font-semibold text-text-secondary dark:text-gray-400 uppercase tracking-wider">Active Sessions</th>
                </tr>
              </thead>
              <tbody>
                {liveSessions.map((session, idx) => (
                  <tr
                    key={`${session.systemId}-${idx}`}
                    className="border-b border-gray-100 dark:border-gray-700 last:border-none hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
                  >
                    <td className="px-3 py-1.5 text-xs font-medium text-text-primary dark:text-white">{session.systemId}</td>
                    <td className="px-3 py-1.5 text-xs text-text-secondary dark:text-gray-300">{session.client_name}</td>
                    <td className="px-3 py-1.5 text-xs text-text-secondary dark:text-gray-300">{session.companyName}</td>
                    <td className="px-3 py-1.5 text-xs text-text-secondary dark:text-gray-300">{session.active_sessions}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-xs sm:text-sm text-text-secondary dark:text-gray-400 text-center py-6">
              No active live client sessions.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export default Dashboard;