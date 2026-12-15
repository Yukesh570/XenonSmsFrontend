import React, { useCallback, useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Globe,
  History,
  Home,
  Laptop,
  LogOut,
  Monitor,
  ShieldAlert,
  Smartphone,
  Tablet,
  Terminal,
  UserCheck,
  Users,
} from "lucide-react";
import { toast } from "react-toastify";
import {
  getAdminActiveSessionsApi,
  getAdminSessionHistoryApi,
  getAdminSessionOverviewApi,
  getAdminUserSessionsDetailApi,
  revokeAdminSessionApi,
  revokeAllUserSessionsApi,
  revokeBulkSessionsApi,
  type AdminSessionRecord,
  type AdminUserSessionsDetailResponse,
  type SessionAuditRecord,
  type SessionOverviewData,
} from "../../api/sessionControlApi/sessionControlApi";
import { handleLogout } from "../../api/axiosInstance";
import { getCountriesApi } from "../../api/settingApi/countryApi/countryApi";
import { useAuth } from "../../context/AuthContext";
import { isAdminUser } from "../../hooks/usePagePermissions";
import { formatDateTime } from "../../helper/dateFormatter";
import StatusPage from "../../components/ui/StatusPage";
import Button from "../../components/ui/Button";
import Input from "../../components/ui/Input";
import Select from "../../components/ui/Select";
import DatePicker from "../../components/ui/DatePicker";
import FilterCard from "../../components/ui/FilterCard";
import DataTable from "../../components/ui/DataTable";
import StatCard from "../../components/ui/StatCard";
import { Tabs } from "../../components/ui/Tabs";
import ContextMenu, { type ContextMenuItem } from "../../components/ui/ContextMenu";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { CountryFlag } from "../../components/ui/CountryFlag";
import {
  UserSessionDetailModal,
  type DrawerTab,
  type ConfirmModalTrigger,
} from "../../components/modals/AdminSessions/UserSessionDetailModal";
import { ForceLogoutConfirmModal } from "../../components/modals/AdminSessions/ForceLogoutConfirmModal";

type MainTab = "live" | "history";

const ROLE_OPTIONS = [
  { label: "All Roles", value: "" },
  { label: "Admin", value: "ADMIN" },
  { label: "Account Manager", value: "ACCOUNT_MANAGER" },
  { label: "Sales", value: "SALES" },
  { label: "Support", value: "SUPPORT" },
  { label: "NOC", value: "NOC" },
  { label: "Rate", value: "RATE" },
  { label: "Finance", value: "FINANCE" },
];

const STATUS_OPTIONS = [
  { label: "All Statuses", value: "" },
  { label: "Online", value: "ONLINE" },
  { label: "Idle", value: "IDLE" },
  { label: "Offline", value: "OFFLINE" },
  { label: "Unknown", value: "UNKNOWN" },
];

const DEVICE_OPTIONS = [
  { label: "All Devices", value: "" },
  { label: "Desktop", value: "DESKTOP" },
  { label: "Mobile", value: "MOBILE" },
  { label: "Tablet", value: "TABLET" },
  { label: "API", value: "API" },
];

const EVENT_TYPE_OPTIONS = [
  { label: "All Events", value: "" },
  { label: "Login Success", value: "LOGIN_SUCCESS" },
  { label: "Login Failed", value: "LOGIN_FAILED" },
  { label: "2FA Challenge", value: "LOGIN_2FA_REQUIRED" },
  { label: "Explicit Logout", value: "LOGOUT" },
  { label: "Session Revoked", value: "SESSION_REVOKED" },
  { label: "Revoke All", value: "SESSION_REVOKE_ALL" },
  { label: "Bulk Revoke", value: "SESSION_REVOKE_BULK" },
  { label: "Password Changed", value: "PASSWORD_CHANGED" },
  { label: "Account Disabled", value: "ACCOUNT_DISABLED" },
];

const OUTCOME_OPTIONS = [
  { label: "All Outcomes", value: "" },
  { label: "Success", value: "SUCCESS" },
  { label: "Failed", value: "FAILED" },
  { label: "Idempotent", value: "IDEMPOTENT" },
];

const HISTORY_HEADERS = [
  "S.N.",
  "Timestamp",
  "Event",
  "User",
  "Admin Actor",
  "Device",
  "Masked IP",
  "Approx. Location",
  "Reason",
  "Ref",
];

const formatLocalDate = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const formatRelativeTime = (iso?: string | null): string => {
  if (!iso) return "-";
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return "-";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 10) return "Just now";
  if (diffSec < 60) return `${diffSec}s ago`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
};

const getEventBadgeStatus = (eventType: string): string => {
  if (
    eventType.includes("REVOKE") ||
    eventType === "LOGIN_FAILED" ||
    eventType === "ACCOUNT_DISABLED"
  ) {
    return "FAILED";
  }
  if (eventType === "LOGIN_SUCCESS") return "ACTIVE";
  if (eventType === "LOGOUT") return "LOGGED_OUT";
  return "INFO";
};

const DeviceIcon: React.FC<{ deviceClass?: string }> = ({ deviceClass }) => {
  switch ((deviceClass || "").toUpperCase()) {
    case "MOBILE":
      return <Smartphone size={15} className="text-primary shrink-0" />;
    case "TABLET":
      return <Tablet size={15} className="text-primary shrink-0" />;
    case "API":
      return <Terminal size={15} className="text-primary shrink-0" />;
    case "DESKTOP":
      return <Monitor size={15} className="text-text-secondary dark:text-gray-400 shrink-0" />;
    default:
      return <Laptop size={15} className="text-text-secondary dark:text-gray-400 shrink-0" />;
  }
};

const AdminSessionControl: React.FC = () => {
  const { payload } = useAuth();
  const isAdmin = isAdminUser(payload?.userType);

  const [activeTab, setActiveTab] = useState<MainTab>("live");
  const [autoRefresh] = useState(true);

  // Overview KPIs
  const [overview, setOverview] = useState<SessionOverviewData | null>(null);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  // Live Sessions state
  const [sessions, setSessions] = useState<AdminSessionRecord[]>([]);
  const [sessionsTotal, setSessionsTotal] = useState(0);
  const [sessionsPage, setSessionsPage] = useState(1);
  const [sessionsPerPage, setSessionsPerPage] = useState(25);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [redisHealthy, setRedisHealthy] = useState(true);
  const [selectedSessionIds, setSelectedSessionIds] = useState<Set<string>>(new Set());

  // Live filters (draft vs applied for explicit FilterCard Search/Clear UX)
  const [countryOptions, setCountryOptions] = useState<
    { label: string; value: string; icon?: React.ReactNode }[]
  >([{ label: "All Countries", value: "" }]);
  const [liveFilters, setLiveFilters] = useState({
    search: "",
    role: "",
    status: "",
    device: "",
    country: "",
  });
  const [appliedLiveFilters, setAppliedLiveFilters] = useState(liveFilters);

  // History state
  const [historyRows, setHistoryRows] = useState<SessionAuditRecord[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPerPage, setHistoryPerPage] = useState(25);
  const [historyLoading, setHistoryLoading] = useState(false);

  const [historyFilters, setHistoryFilters] = useState<{
    search: string;
    eventType: string;
    outcome: string;
    dateFrom: Date | null;
    dateTo: Date | null;
  }>({
    search: "",
    eventType: "",
    outcome: "",
    dateFrom: null,
    dateTo: null,
  });
  const [appliedHistoryFilters, setAppliedHistoryFilters] = useState(historyFilters);

  // User Detail Drawer
  const [drawerUserId, setDrawerUserId] = useState<number | null>(null);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>("sessions");
  const [drawerData, setDrawerData] = useState<AdminUserSessionsDetailResponse | null>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);

  // Confirmation Modal
  const [confirmModal, setConfirmModal] = useState<ConfirmModalTrigger | null>(null);
  const [contextMenuPos, setContextMenuPos] = useState<{ x: number; y: number } | null>(null);
  const [contextSession, setContextSession] = useState<AdminSessionRecord | null>(null);
  const [liveSort, setLiveSort] = useState<{ colIdx: number; direction: "asc" | "desc" } | null>(null);
  const [historySort, setHistorySort] = useState<{ colIdx: number; direction: "asc" | "desc" } | null>(null);
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [liveColumnOrder, setLiveColumnOrder] = useState<string[]>([
    "user",
    "role",
    "device",
    "maskedIp",
    "location",
    "loginTime",
    "lastActivity",
    "status",
  ]);

  const sortedSessions = React.useMemo(() => {
    if (!liveSort) return sessions;
    const offset = isSelectMode ? 2 : 1;
    const colKey = liveColumnOrder[liveSort.colIdx - offset];
    if (!colKey) return sessions;
    const dir = liveSort.direction === "asc" ? 1 : -1;
    return [...sessions].sort((a, b) => {
      const getVal = (s: AdminSessionRecord): string | number => {
        switch (colKey) {
          case "user": return (s.username || "").toLowerCase();
          case "role": return (s.role || "").toLowerCase();
          case "device": return `${s.deviceClass || ""} ${s.os || ""} ${s.browser || ""}`.toLowerCase();
          case "maskedIp": return (s.maskedIp || "").toLowerCase();
          case "location": return (s.approximateLocation || "").toLowerCase();
          case "loginTime": return s.createdAt ? new Date(s.createdAt).getTime() : 0;
          case "lastActivity": return s.lastActivityAt ? new Date(s.lastActivityAt).getTime() : 0;
          case "status": return (s.status || "").toLowerCase();
          default: return "";
        }
      };
      const va = getVal(a);
      const vb = getVal(b);
      if (va < vb) return -1 * dir;
      if (va > vb) return 1 * dir;
      return 0;
    });
  }, [sessions, liveSort, liveColumnOrder, isSelectMode]);

  const sortedHistoryRows = React.useMemo(() => {
    if (!historySort) return historyRows;
    const dir = historySort.direction === "asc" ? 1 : -1;
    return [...historyRows].sort((a, b) => {
      const getVal = (r: SessionAuditRecord): string | number => {
        switch (historySort.colIdx) {
          case 1: return r.createdAt ? new Date(r.createdAt).getTime() : 0;
          case 2: return (r.eventType || "").toLowerCase();
          case 3: return (r.username || "").toLowerCase();
          case 4: return (r.actor || "").toLowerCase();
          case 5: return `${r.browser || ""} ${r.os || ""}`.toLowerCase();
          case 6: return (r.maskedIp || "").toLowerCase();
          case 7: return (r.approximateLocation || "").toLowerCase();
          case 8: return (r.reason || "").toLowerCase();
          default: return "";
        }
      };
      const va = getVal(a);
      const vb = getVal(b);
      if (va < vb) return -1 * dir;
      if (va > vb) return 1 * dir;
      return 0;
    });
  }, [historyRows, historySort]);
  const [revokeReason, setRevokeReason] = useState("");
  const [confirmSelfChecked, setConfirmSelfChecked] = useState(false);
  const [isRevoking, setIsRevoking] = useState(false);

  const fetchOverview = useCallback(async () => {
    try {
      const data = await getAdminSessionOverviewApi();
      setOverview(data);
      setRedisHealthy(data.redisHealthy);
      setOverviewError(null);
    } catch {
      setOverviewError("Unable to load session monitoring overview.");
    }
  }, []);

  const fetchActiveSessions = useCallback(
    async (silent = false) => {
      if (!silent) setSessionsLoading(true);
      try {
        const res = await getAdminActiveSessionsApi({
          page: sessionsPage,
          page_size: sessionsPerPage,
          search: appliedLiveFilters.search,
          role: appliedLiveFilters.role,
          status: appliedLiveFilters.status,
          device: appliedLiveFilters.device,
          country: appliedLiveFilters.country,
        });
        setSessions(res.results || []);
        setSessionsTotal(res.count || 0);
        setRedisHealthy(res.redisHealthy);
      } catch {
        if (!silent) toast.error("Failed to fetch active sessions.");
      } finally {
        if (!silent) setSessionsLoading(false);
      }
    },
    [sessionsPage, sessionsPerPage, appliedLiveFilters]
  );

  const fetchHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const res = await getAdminSessionHistoryApi({
        page: historyPage,
        page_size: historyPerPage,
        search: appliedHistoryFilters.search,
        eventType: appliedHistoryFilters.eventType,
        outcome: appliedHistoryFilters.outcome,
        date_from: appliedHistoryFilters.dateFrom
          ? formatLocalDate(appliedHistoryFilters.dateFrom)
          : undefined,
        date_to: appliedHistoryFilters.dateTo
          ? formatLocalDate(appliedHistoryFilters.dateTo)
          : undefined,
      });
      setHistoryRows(res.results || []);
      setHistoryTotal(res.count || 0);
    } catch {
      toast.error("Failed to fetch login & audit history.");
    } finally {
      setHistoryLoading(false);
    }
  }, [historyPage, historyPerPage, appliedHistoryFilters]);

  const fetchUserDrawer = useCallback(async (userId: number) => {
    setDrawerLoading(true);
    try {
      const data = await getAdminUserSessionsDetailApi(userId);
      setDrawerData(data);
    } catch {
      toast.error("Failed to load user session details.");
    } finally {
      setDrawerLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    fetchOverview();
  }, [isAdmin, fetchOverview]);

  useEffect(() => {
    if (!isAdmin) return;
    getCountriesApi("country", 1, 1000)
      .then((res: any) => {
        const list = res?.results || (Array.isArray(res) ? res : []);
        const opts = list
          .filter((c: any) => c?.name)
          .map((c: any) => ({
            label: c.name,
            value: c.name,
            ...(c.iso2 ? { icon: <CountryFlag iso2={c.iso2} /> } : {}),
          }));
        setCountryOptions([{ label: "All Countries", value: "" }, ...opts]);
      })
      .catch(() => console.error("Failed to load countries"));
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    if (activeTab === "live") {
      fetchActiveSessions();
    } else {
      fetchHistory();
    }
  }, [isAdmin, activeTab, fetchActiveSessions, fetchHistory]);

  // Event-driven WebSocket updates for Live Sessions & KPIs (no continuous HTTP polling)
  useEffect(() => {
    if (!isAdmin || !autoRefresh || activeTab !== "live") return;

    const wsBase = String(import.meta.env.VITE_WS_BASE_URL || "").replace(/\/+$/, "");
    if (!wsBase) return;

    let isMounted = true;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let debounceTimer: number | null = null;
    let wasRevoked = false;

    const scheduleRefresh = () => {
      if (debounceTimer) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        if (!isMounted) return;
        fetchOverview();
        fetchActiveSessions(true);
      }, 400);
    };

    const connect = () => {
      const token = localStorage.getItem("accessToken") || "";
      if (!token) return;

      ws = new WebSocket(`${wsBase}/ws/status/?token=${encodeURIComponent(token)}`);

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.action === "session_revoked") {
            wasRevoked = true;
            try {
              ws?.close();
            } catch {
              // ignore
            }
            handleLogout(msg.reason || "Your session was ended by an administrator.");
            return;
          }
          if (msg.action === "admin_sessions_changed") {
            scheduleRefresh();
          }
        } catch {
          // ignore non-JSON frames
        }
      };

      ws.onclose = (event) => {
        if (wasRevoked || event.code === 4003) {
          handleLogout("Your session was ended by an administrator.");
          return;
        }
        if (isMounted) {
          reconnectTimer = window.setTimeout(connect, 5000);
        }
      };
    };

    connect();

    // Quiet 60s reconciliation sweep (only while tab is visible) to catch silent
    // Redis TTL transitions (Online -> Idle / Online -> Offline) and keep
    // relative "Last Activity" labels fresh without continuous polling.
    const reconcileInterval = window.setInterval(() => {
      if (!isMounted || document.hidden) return;
      fetchOverview();
      fetchActiveSessions(true);
    }, 60_000);

    return () => {
      isMounted = false;
      window.clearInterval(reconcileInterval);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (debounceTimer) window.clearTimeout(debounceTimer);
      if (ws) {
        try {
          ws.close();
        } catch {
          // ignore
        }
      }
    };
  }, [isAdmin, autoRefresh, activeTab, fetchOverview, fetchActiveSessions]);

  const handleLiveSearch = () => {
    setSessionsPage(1);
    setSelectedSessionIds(new Set());
    setAppliedLiveFilters({ ...liveFilters });
  };

  const handleLiveClear = () => {
    const empty = { search: "", role: "", status: "", device: "", country: "" };
    setLiveFilters(empty);
    setAppliedLiveFilters(empty);
    setSessionsPage(1);
    setSelectedSessionIds(new Set());
  };

  const handleHistorySearch = () => {
    setHistoryPage(1);
    setAppliedHistoryFilters({ ...historyFilters });
  };

  const handleHistoryClear = () => {
    const empty = {
      search: "",
      eventType: "",
      outcome: "",
      dateFrom: null,
      dateTo: null,
    };
    setHistoryFilters(empty);
    setAppliedHistoryFilters(empty);
    setHistoryPage(1);
  };

  const openUserDrawer = (userId: number, initialTab: DrawerTab = "sessions") => {
    setDrawerUserId(userId);
    setDrawerTab(initialTab);
    fetchUserDrawer(userId);
  };

  const toggleSelectSession = (sid: string) => {
    setSelectedSessionIds((prev) => {
      const next = new Set(prev);
      if (next.has(sid)) next.delete(sid);
      else next.add(sid);
      return next;
    });
  };

  const allOnPageSelected =
    sessions.length > 0 && sessions.every((s) => selectedSessionIds.has(s.id));

  const toggleSelectAllOnPage = () => {
    if (sessions.length === 0) return;
    if (allOnPageSelected) {
      setSelectedSessionIds(new Set());
    } else {
      setSelectedSessionIds(new Set(sessions.map((s) => s.id)));
    }
  };

  const openRevokeModal = (state: ConfirmModalTrigger) => {
    setConfirmModal(state);
    setRevokeReason("");
    setConfirmSelfChecked(false);
  };

  const executeRevocation = async () => {
    if (!confirmModal) return;
    if (confirmModal.includesSelf && !confirmSelfChecked) {
      toast.warning("Please confirm that you want to revoke your own active session.");
      return;
    }

    setIsRevoking(true);
    try {
      if (confirmModal.mode === "single" && confirmModal.session) {
        const res = await revokeAdminSessionApi(confirmModal.session.id, {
          reason: revokeReason.trim() || undefined,
          confirmSelf: confirmModal.includesSelf,
        });
        toast.success(
          res.alreadyRevoked
            ? `Session was already revoked (Ref: ${res.correlationId.slice(0, 8)}).`
            : `Session revoked for ${confirmModal.session.username} (Ref: ${res.correlationId.slice(0, 8)}).`
        );
      } else if (confirmModal.mode === "all" && confirmModal.userId) {
        const res = await revokeAllUserSessionsApi(confirmModal.userId, {
          reason: revokeReason.trim() || undefined,
          confirmSelf: confirmModal.includesSelf,
        });
        toast.success(
          `Revoked ${res.revokedCount} session(s) for ${res.username} (Ref: ${res.correlationId.slice(0, 8)}).`
        );
      } else if (confirmModal.mode === "bulk" && confirmModal.sessionIds) {
        const res = await revokeBulkSessionsApi({
          sessionIds: confirmModal.sessionIds,
          reason: revokeReason.trim() || undefined,
          confirmSelf: confirmModal.includesSelf,
        });
        toast.success(
          `Bulk revoked ${res.revokedSessions} session(s) across ${res.affectedUsers} user(s) (Ref: ${res.correlationId.slice(0, 8)}).`
        );
        setSelectedSessionIds(new Set());
      }

      setConfirmModal(null);
      fetchOverview();
      fetchActiveSessions(true);
      if (drawerUserId) {
        fetchUserDrawer(drawerUserId);
      }
    } catch (err: any) {
      const detail = err?.response?.data?.detail || "Failed to revoke session(s).";
      toast.error(detail);
    } finally {
      setIsRevoking(false);
    }
  };

  if (!isAdmin) {
    return (
      <StatusPage
        code="403"
        title="Admin Access Required"
        description="Session Control & Device Visibility is restricted to ADMIN users."
        illustration={<ShieldAlert size={64} className="text-primary mb-4" />}
      />
    );
  }

  return (
    <div className="container mx-auto space-y-4">
      {/* Page Header & Breadcrumb */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-text-primary dark:text-white">
            Session Control
          </h1>
          <p className="text-xs text-text-secondary dark:text-gray-400 mt-0.5">
            Monitor live authenticated sessions, approximate IP locations, and enforce remote force logout.
          </p>
        </div>

        <div className="flex items-center space-x-2 text-sm text-text-secondary">
          <Home size={16} className="text-gray-400" />
          <NavLink to="/dashboard" className="text-gray-400 hover:text-primary">
            Home
          </NavLink>
          <span>/</span>
          <span className="text-text-primary dark:text-white">Session Control</span>
        </div>
      </div>

      {/* Monitoring Degraded / Error Banner */}
      {(!redisHealthy || overviewError) && (
        <div className="flex items-start gap-3 p-3.5 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-900/20 dark:border-amber-700 text-amber-800 dark:text-amber-200 text-xs sm:text-sm">
          <AlertTriangle size={18} className="shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">
              {overviewError ? "Monitoring Unavailable" : "Presence Monitoring Degraded"}
            </p>
            <p className="text-xs opacity-90 mt-0.5">
              {overviewError ||
                "Redis presence cache is temporarily unreachable. Live ONLINE/IDLE statuses are shown as UNKNOWN; database-backed revocation remains active."}
            </p>
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <StatCard
          title="Total Users"
          value={overview ? overview.totalUsers : "—"}
          icon={<Users />}
        />
        <StatCard
          title="Online Users"
          value={overview ? (overview.onlineUsers !== null ? overview.onlineUsers : "N/A") : "—"}
          valueClassName="text-emerald-600 dark:text-emerald-400"
          icon={<UserCheck />}
        />
        <StatCard
          title="Active Sessions"
          value={overview ? overview.activeSessions : "—"}
          icon={<Activity />}
        />
        <StatCard
          title="Multi-Device Users"
          value={overview ? overview.multiSessionUsers : "—"}
          icon={<Laptop />}
        />
        <StatCard
          title="Today Logins"
          value={overview ? overview.todaySuccessfulLogins : "—"}
          icon={<CheckCircle2 />}
        />
        <StatCard
          title="Failed / Revoked (24h)"
          value={overview ? `${overview.failedLogins24h} / ${overview.recentRevocations24h}` : "—"}
          icon={<ShieldAlert />}
        />
      </div>

      {/* Main Tabs */}
      <Tabs<MainTab>
        tabs={[
          { id: "live", label: "Live Sessions", icon: <Activity size={16} /> },
          { id: "history", label: "Login & Audit History", icon: <History size={16} /> },
        ]}
        activeTab={activeTab}
        onChange={setActiveTab}
        variant="line"
      />

      {/* TAB 1: LIVE SESSIONS */}
      {activeTab === "live" && (
        <div className="space-y-3">
          <FilterCard onSearch={handleLiveSearch} onClear={handleLiveClear}>
            <Input
              label="Search"
              value={liveFilters.search}
              onChange={(e) => setLiveFilters((prev) => ({ ...prev, search: e.target.value }))}
              placeholder="User, browser, OS..."
            />
            <Select
              label="Role"
              value={liveFilters.role}
              onChange={(val) => setLiveFilters((prev) => ({ ...prev, role: val }))}
              options={ROLE_OPTIONS}
              placeholder="All Roles"
            />
            <Select
              label="Status"
              value={liveFilters.status}
              onChange={(val) => setLiveFilters((prev) => ({ ...prev, status: val }))}
              options={STATUS_OPTIONS}
              placeholder="All Statuses"
            />
            <Select
              label="Device"
              value={liveFilters.device}
              onChange={(val) => setLiveFilters((prev) => ({ ...prev, device: val }))}
              options={DEVICE_OPTIONS}
              placeholder="All Devices"
            />
            <Select
              label="Country"
              value={liveFilters.country}
              onChange={(val) => setLiveFilters((prev) => ({ ...prev, country: val }))}
              options={countryOptions}
              placeholder="All Countries"
              allowCustomValue={true}
            />
          </FilterCard>

          <DataTable
            serverSide={true}
            data={sortedSessions}
            totalItems={sessionsTotal}
            currentPage={sessionsPage}
            rowsPerPage={sessionsPerPage}
            onPageChange={(page) => {
              setSessionsPage(page);
              setSelectedSessionIds(new Set());
            }}
            onRowsPerPageChange={(rows) => {
              setSessionsPerPage(rows);
              setSessionsPage(1);
              setSelectedSessionIds(new Set());
            }}
            density="compact"
            headers={[
              ...(isSelectMode ? [""] : []),
              "S.N.",
              ...liveColumnOrder.map((k) => {
                const map: Record<string, string> = {
                  user: "User",
                  role: "Role",
                  device: "Device / OS / Browser",
                  maskedIp: "Masked IP",
                  location: "Approx. Location",
                  loginTime: "Login Time",
                  lastActivity: "Last Activity",
                  status: "Status",
                };
                return map[k] || k;
              }),
            ]}
            onReorderColumns={(fromIdx, toIdx) => {
              setLiveColumnOrder((prev) => {
                if (fromIdx < 0 || toIdx < 0 || fromIdx >= prev.length || toIdx >= prev.length) return prev;
                const next = [...prev];
                const [moved] = next.splice(fromIdx, 1);
                next.splice(toIdx, 0, moved);
                return next;
              });
            }}
            sortColumnIndex={liveSort?.colIdx ?? null}
            sortDirection={liveSort?.direction ?? null}
            onSort={(colIdx) => {
              const offset = isSelectMode ? 2 : 1;
              if (colIdx < offset) return;
              setLiveSort((prev) => {
                if (prev?.colIdx !== colIdx) return { colIdx, direction: "asc" };
                if (prev.direction === "asc") return { colIdx, direction: "desc" };
                return null;
              });
            }}
            isLoading={sessionsLoading}
            emptyMessage="No active sessions match the current filters."
            headerActions={
              isSelectMode ? (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-primary mr-1">
                    {selectedSessionIds.size} selected
                  </span>
                  {sessions.length > 0 && (
                    <Button variant="secondary" size="xs" onClick={toggleSelectAllOnPage}>
                      {allOnPageSelected ? "Deselect All" : "Select All"}
                    </Button>
                  )}
                  {selectedSessionIds.size > 0 && (
                    <Button
                      variant="danger"
                      size="xs"
                      leftIcon={<LogOut size={13} />}
                      onClick={() => {
                        const ids = Array.from(selectedSessionIds);
                        const includesSelf = sessions.some(
                          (s) => selectedSessionIds.has(s.id) && s.isCurrentSession
                        );
                        openRevokeModal({
                          mode: "bulk",
                          sessionIds: ids,
                          sessionCount: ids.length,
                          includesSelf,
                        });
                      }}
                    >
                      Force Logout ({selectedSessionIds.size})
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    size="xs"
                    onClick={() => {
                      setIsSelectMode(false);
                      setSelectedSessionIds(new Set());
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              ) : undefined
            }
            renderRow={(s, idx) => (
              <tr
                key={s.id}
                onClick={() => {
                  if (isSelectMode) toggleSelectSession(s.id);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setContextSession(s);
                  setContextMenuPos({ x: e.clientX, y: e.clientY });
                }}
                className={`hover:bg-gray-50 dark:hover:bg-gray-700/40 border-b border-gray-200 dark:border-gray-700 transition-colors ${
                  isSelectMode ? "cursor-pointer" : "cursor-context-menu"
                } ${selectedSessionIds.has(s.id) ? "bg-primary/5 dark:bg-primary/10" : ""} ${
                  s.isCurrentSession ? "border-l-2 border-l-primary" : ""
                }`}
              >
                {isSelectMode && (
                  <td className="!px-0 py-2.5 text-center" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center justify-center w-full">
                      <input
                        type="checkbox"
                        checked={selectedSessionIds.has(s.id)}
                        onChange={() => toggleSelectSession(s.id)}
                        className="w-4 h-4 rounded border-gray-300 dark:border-gray-600 accent-primary cursor-pointer"
                      />
                    </div>
                  </td>
                )}
                <td className="px-4 py-2.5 text-xs text-text-secondary dark:text-gray-400 whitespace-nowrap">
                  {(sessionsPage - 1) * sessionsPerPage + idx + 1}
                </td>
                {liveColumnOrder.map((colKey) => {
                  switch (colKey) {
                    case "user":
                      return (
                        <td key={colKey} className="px-4 py-2.5 text-sm whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openUserDrawer(s.userId, "sessions")}
                            className="text-left group flex items-center gap-2"
                          >
                            <span className="font-semibold text-primary group-hover:underline">
                              {s.username}
                            </span>
                            {s.isCurrentSession && (
                              <span
                                className="text-xs font-normal text-text-secondary dark:text-gray-400"
                                title="Your current active session"
                              >
                                (You)
                              </span>
                            )}
                          </button>
                        </td>
                      );
                    case "role":
                      return (
                        <td key={colKey} className="px-4 py-2.5 text-xs text-text-secondary dark:text-gray-300 whitespace-nowrap">
                          {s.role || "-"}
                        </td>
                      );
                    case "device":
                      return (
                        <td key={colKey} className="px-4 py-2.5 text-sm whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <DeviceIcon deviceClass={s.deviceClass} />
                            <span className="text-text-primary dark:text-gray-200">
                              {s.browser} · {s.os}
                            </span>
                          </div>
                        </td>
                      );
                    case "maskedIp":
                      return (
                        <td key={colKey} className="px-4 py-2.5 font-mono text-xs text-text-secondary dark:text-gray-300 whitespace-nowrap">
                          {s.maskedIp || "-"}
                        </td>
                      );
                    case "location":
                      return (
                        <td
                          key={colKey}
                          className="px-4 py-2.5 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap"
                          title="Approximate IP geolocation (VPN/proxy/NAT may misrepresent actual location)."
                        >
                          <div className="flex items-center gap-1.5">
                            {s.geoCountryCode ? (
                              <CountryFlag iso2={s.geoCountryCode} name={s.geoCountry} />
                            ) : (
                              <Globe size={13} className="text-gray-400 shrink-0" />
                            )}
                            <span>{s.approximateLocation || "-"}</span>
                          </div>
                        </td>
                      );
                    case "loginTime":
                      return (
                        <td key={colKey} className="px-4 py-2.5 text-xs text-text-secondary dark:text-gray-300 whitespace-nowrap">
                          {formatDateTime(s.createdAt)}
                        </td>
                      );
                    case "lastActivity":
                      return (
                        <td key={colKey} className="px-4 py-2.5 text-xs text-text-secondary dark:text-gray-300 whitespace-nowrap">
                          <div className="flex items-center gap-1" title={formatDateTime(s.lastActivityAt)}>
                            <Clock size={12} className="text-gray-400 shrink-0" />
                            <span>{formatRelativeTime(s.lastActivityAt)}</span>
                          </div>
                        </td>
                      );
                    case "status":
                      return (
                        <td key={colKey} className="px-4 py-2.5 whitespace-nowrap">
                          <StatusBadge status={s.status} />
                        </td>
                      );
                    default:
                      return null;
                  }
                })}
              </tr>
            )}
          />
        </div>
      )}

      {/* TAB 2: LOGIN & AUDIT HISTORY */}
      {activeTab === "history" && (
        <div className="space-y-3">
          <FilterCard onSearch={handleHistorySearch} onClear={handleHistoryClear}>
            <Input
              label="Search"
              value={historyFilters.search}
              onChange={(e) => setHistoryFilters((prev) => ({ ...prev, search: e.target.value }))}
              placeholder="User, actor, reason..."
            />
            <Select
              label="Event Type"
              value={historyFilters.eventType}
              onChange={(val) => setHistoryFilters((prev) => ({ ...prev, eventType: val }))}
              options={EVENT_TYPE_OPTIONS}
              placeholder="All Events"
            />
            <Select
              label="Outcome"
              value={historyFilters.outcome}
              onChange={(val) => setHistoryFilters((prev) => ({ ...prev, outcome: val }))}
              options={OUTCOME_OPTIONS}
              placeholder="All Outcomes"
            />
            <DatePicker
              label="Date From"
              selected={historyFilters.dateFrom}
              onChange={(val) => setHistoryFilters((prev) => ({ ...prev, dateFrom: val }))}
              placeholder="From"
              isClearable
            />
            <DatePicker
              label="Date To"
              selected={historyFilters.dateTo}
              onChange={(val) => setHistoryFilters((prev) => ({ ...prev, dateTo: val }))}
              placeholder="To"
              isClearable
            />
          </FilterCard>

          <DataTable
            serverSide={true}
            data={sortedHistoryRows}
            totalItems={historyTotal}
            currentPage={historyPage}
            rowsPerPage={historyPerPage}
            onPageChange={setHistoryPage}
            onRowsPerPageChange={(rows) => {
              setHistoryPerPage(rows);
              setHistoryPage(1);
            }}
            density="compact"
            headers={HISTORY_HEADERS}
            sortColumnIndex={historySort?.colIdx ?? null}
            sortDirection={historySort?.direction ?? null}
            onSort={(colIdx) => {
              if (colIdx === 0) return;
              setHistorySort((prev) => {
                if (prev?.colIdx !== colIdx) return { colIdx, direction: "asc" };
                if (prev.direction === "asc") return { colIdx, direction: "desc" };
                return null;
              });
            }}
            isLoading={historyLoading}
            emptyMessage="No audit events match the selected filters."
            renderRow={(row, index) => (
              <tr
                key={row.id}
                className="hover:bg-gray-50 dark:hover:bg-gray-700/40 border-b border-gray-200 dark:border-gray-700 transition-colors"
              >
                <td className="px-4 py-3 text-sm text-text-primary dark:text-white">
                  {(historyPage - 1) * historyPerPage + index + 1}
                </td>
                <td className="px-4 py-3 text-xs text-text-secondary dark:text-gray-300 whitespace-nowrap">
                  {formatDateTime(row.createdAt)}
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <StatusBadge
                    status={getEventBadgeStatus(row.eventType)}
                    customText={row.eventType.replace(/_/g, " ")}
                  />
                </td>
                <td className="px-4 py-3 text-sm font-medium whitespace-nowrap">
                  {row.userId ? (
                    <button
                      type="button"
                      onClick={() => openUserDrawer(row.userId!, "history")}
                      className="text-primary font-semibold hover:underline"
                    >
                      {row.username}
                    </button>
                  ) : (
                    <span className="text-text-secondary dark:text-gray-300">
                      {row.username || "-"}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap">
                  {row.actor || "-"}
                </td>
                <td className="px-4 py-3 text-xs text-text-secondary dark:text-gray-300 whitespace-nowrap">
                  {row.browser || row.os ? `${row.browser} / ${row.os}` : "-"}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-text-secondary dark:text-gray-300 whitespace-nowrap">
                  {row.maskedIp || "-"}
                </td>
                <td
                  className="px-4 py-3 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap"
                  title="Approximate IP geolocation (VPN/proxy/NAT may misrepresent actual location)."
                >
                  <div className="flex items-center gap-1.5">
                    {row.geoCountryCode ? (
                      <CountryFlag iso2={row.geoCountryCode} name={row.geoCountry} />
                    ) : (
                      <Globe size={13} className="text-gray-400 shrink-0" />
                    )}
                    <span>{row.approximateLocation || "-"}</span>
                  </div>
                </td>
                <td
                  className="px-4 py-3 text-xs text-text-secondary dark:text-gray-300 max-w-[220px] truncate"
                  title={row.reason}
                >
                  {row.reason || "-"}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-text-secondary dark:text-gray-400 whitespace-nowrap">
                  {row.correlationId ? row.correlationId.slice(0, 8) : "-"}
                </td>
              </tr>
            )}
          />
        </div>
      )}

      <UserSessionDetailModal
        isOpen={drawerUserId !== null}
        onClose={() => {
          setDrawerUserId(null);
          setDrawerData(null);
        }}
        drawerData={drawerData}
        drawerLoading={drawerLoading}
        drawerTab={drawerTab}
        onTabChange={setDrawerTab}
        onOpenRevokeModal={openRevokeModal}
        formatRelativeTime={formatRelativeTime}
      />

      <ForceLogoutConfirmModal
        confirmModal={confirmModal}
        onClose={() => setConfirmModal(null)}
        revokeReason={revokeReason}
        onReasonChange={setRevokeReason}
        confirmSelfChecked={confirmSelfChecked}
        onConfirmSelfChange={setConfirmSelfChecked}
        isRevoking={isRevoking}
        onConfirm={executeRevocation}
      />

      <ContextMenu
        position={contextMenuPos}
        onClose={() => setContextMenuPos(null)}
        items={
          contextSession
            ? ([
                {
                  label: "View User Details",
                  icon: <Users size={14} />,
                  onClick: () => openUserDrawer(contextSession.userId, "sessions"),
                },
                {
                  label: isSelectMode ? "Exit Select Mode" : "Select Rows",
                  icon: <CheckCircle2 size={14} />,
                  onClick: () => {
                    if (isSelectMode) {
                      setIsSelectMode(false);
                      setSelectedSessionIds(new Set());
                    } else {
                      setIsSelectMode(true);
                      toggleSelectSession(contextSession.id);
                    }
                  },
                },
                {
                  label: "Force Logout Session",
                  icon: <LogOut size={14} />,
                  variant: "danger",
                  onClick: () =>
                    openRevokeModal({
                      mode: "single",
                      session: contextSession,
                      sessionCount: 1,
                      includesSelf: contextSession.isCurrentSession,
                    }),
                },
              ] as ContextMenuItem[])
            : []
        }
      />
    </div>
  );
};

export default AdminSessionControl;
