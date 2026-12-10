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
  RefreshCw,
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
import LoadingSpinner from "../../components/ui/LoadingSpinner";
import Button from "../../components/ui/Button";
import Input from "../../components/ui/Input";
import Select from "../../components/ui/Select";
import DatePicker from "../../components/ui/DatePicker";
import FilterCard from "../../components/ui/FilterCard";
import DataTable from "../../components/ui/DataTable";
import StatCard from "../../components/ui/StatCard";
import ToggleSwitch from "../../components/ui/ToggleSwitch";
import Modal from "../../components/ui/Modal";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { CountryFlag } from "../../components/ui/CountryFlag";

type MainTab = "live" | "history";
type DrawerTab = "profile" | "sessions" | "history" | "security";

interface ConfirmModalState {
  mode: "single" | "all" | "bulk";
  session?: AdminSessionRecord;
  userId?: number;
  username?: string;
  sessionIds?: string[];
  sessionCount: number;
  includesSelf: boolean;
}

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

const LIVE_HEADERS = [
  "Select",
  "User",
  "Device / OS / Browser",
  "Masked IP",
  "Approx. Location",
  "Login Time",
  "Last Activity",
  "Status",
  "Action",
];

const HISTORY_HEADERS = [
  "S.N.",
  "Timestamp",
  "Event",
  "User",
  "Admin Actor",
  "Device",
  "Masked IP / Location",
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
  const [autoRefresh, setAutoRefresh] = useState(true);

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
  const [confirmModal, setConfirmModal] = useState<ConfirmModalState | null>(null);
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

    return () => {
      isMounted = false;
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

  const openRevokeModal = (state: ConfirmModalState) => {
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
    <div className="container mx-auto px-4 pb-6 sm:px-6 lg:px-8 space-y-4">
      {/* Page Header & Breadcrumb */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-text-primary dark:text-white">
            Session Control
          </h1>
          <p className="text-xs text-text-secondary dark:text-gray-400 mt-0.5">
            Monitor live authenticated sessions, approximate IP locations, and enforce remote force logout.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {activeTab === "live" && (
            <ToggleSwitch
              label="Live (WebSocket)"
              checked={autoRefresh}
              onChange={setAutoRefresh}
            />
          )}
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<RefreshCw size={14} />}
            onClick={() => {
              fetchOverview();
              if (activeTab === "live") fetchActiveSessions();
              else fetchHistory();
            }}
          >
            Refresh
          </Button>
          <div className="hidden md:flex items-center space-x-2 text-sm text-text-secondary">
            <Home size={16} className="text-gray-400" />
            <NavLink to="/dashboard" className="text-gray-400 hover:text-primary">
              Home
            </NavLink>
            <span>/</span>
            <span className="text-text-primary dark:text-white font-medium">
              Session Control
            </span>
          </div>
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
          trendText={
            overview ? `${overview.activeUsers} active · ${overview.disabledUsers} disabled` : undefined
          }
          icon={<Users />}
        />
        <StatCard
          title="Online Users"
          value={overview ? (overview.onlineUsers !== null ? overview.onlineUsers : "N/A") : "—"}
          trendText="<90s heartbeat"
          valueClassName="text-emerald-600 dark:text-emerald-400"
          icon={<UserCheck />}
        />
        <StatCard
          title="Active Sessions"
          value={overview ? overview.activeSessions : "—"}
          trendText="Unexpired"
          icon={<Activity />}
        />
        <StatCard
          title="Multi-Device Users"
          value={overview ? overview.multiSessionUsers : "—"}
          trendText="2+ sessions"
          icon={<Laptop />}
        />
        <StatCard
          title="Today Logins"
          value={overview ? overview.todaySuccessfulLogins : "—"}
          trendText="Successful"
          icon={<CheckCircle2 />}
        />
        <StatCard
          title="Failed / Revoked (24h)"
          value={overview ? `${overview.failedLogins24h} / ${overview.recentRevocations24h}` : "—"}
          icon={<ShieldAlert />}
        />
      </div>

      {/* Main Tabs */}
      <div className="border-b border-gray-200 dark:border-gray-700 flex items-center gap-6">
        <button
          type="button"
          onClick={() => setActiveTab("live")}
          className={`pb-2.5 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
            activeTab === "live"
              ? "border-primary text-primary"
              : "border-transparent text-text-secondary hover:text-text-primary dark:text-gray-400 dark:hover:text-gray-200"
          }`}
        >
          <Activity size={16} />
          <span>Live Sessions</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("history")}
          className={`pb-2.5 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
            activeTab === "history"
              ? "border-primary text-primary"
              : "border-transparent text-text-secondary hover:text-text-primary dark:text-gray-400 dark:hover:text-gray-200"
          }`}
        >
          <History size={16} />
          <span>Login &amp; Audit History</span>
        </button>
      </div>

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
            data={sessions}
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
            headers={LIVE_HEADERS}
            isLoading={sessionsLoading}
            emptyMessage="No active sessions match the current filters."
            headerActions={
              <div className="flex items-center gap-2">
                {sessions.length > 0 && (
                  <Button variant="secondary" size="sm" onClick={toggleSelectAllOnPage}>
                    {allOnPageSelected ? "Deselect Page" : "Select Page"}
                  </Button>
                )}
                {selectedSessionIds.size > 0 && (
                  <Button
                    variant="danger"
                    size="sm"
                    leftIcon={<LogOut size={14} />}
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
              </div>
            }
            renderRow={(s) => (
              <tr
                key={s.id}
                className="hover:bg-gray-50 dark:hover:bg-gray-700/40 border-b border-gray-200 dark:border-gray-700 transition-colors"
              >
                <td className="px-4 py-3 text-sm">
                  <input
                    type="checkbox"
                    checked={selectedSessionIds.has(s.id)}
                    onChange={() => toggleSelectSession(s.id)}
                    className="rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
                  />
                </td>
                <td className="px-4 py-3 text-sm whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => openUserDrawer(s.userId, "sessions")}
                    className="text-left group"
                  >
                    <div className="font-semibold text-primary group-hover:underline flex items-center gap-1.5">
                      <span>{s.username}</span>
                      {s.isCurrentSession && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-primary/10 text-primary">
                          Current
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-text-secondary dark:text-gray-400">{s.role}</div>
                  </button>
                </td>
                <td className="px-4 py-3 text-sm whitespace-nowrap">
                  <div className="flex items-center gap-2">
                    <DeviceIcon deviceClass={s.deviceClass} />
                    <div>
                      <div className="font-medium text-text-primary dark:text-gray-200">
                        {s.browser} · {s.os}
                      </div>
                      <div className="text-xs text-text-secondary dark:text-gray-400">
                        {s.deviceClass}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-text-secondary dark:text-gray-300 whitespace-nowrap">
                  {s.maskedIp || "-"}
                </td>
                <td
                  className="px-4 py-3 text-sm text-text-secondary dark:text-gray-300 whitespace-nowrap"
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
                <td className="px-4 py-3 text-xs text-text-secondary dark:text-gray-300 whitespace-nowrap">
                  {formatDateTime(s.createdAt)}
                </td>
                <td className="px-4 py-3 text-xs text-text-secondary dark:text-gray-300 whitespace-nowrap">
                  <div className="flex items-center gap-1" title={formatDateTime(s.lastActivityAt)}>
                    <Clock size={12} className="text-gray-400 shrink-0" />
                    <span>{formatRelativeTime(s.lastActivityAt)}</span>
                  </div>
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <StatusBadge status={s.status} />
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <Button
                    variant="danger"
                    size="xs"
                    leftIcon={<LogOut size={12} />}
                    onClick={() =>
                      openRevokeModal({
                        mode: "single",
                        session: s,
                        sessionCount: 1,
                        includesSelf: s.isCurrentSession,
                      })
                    }
                  >
                    Force Logout
                  </Button>
                </td>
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
            data={historyRows}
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
                <td className="px-4 py-3 text-xs whitespace-nowrap">
                  <div className="font-mono text-text-primary dark:text-gray-200">
                    {row.maskedIp || "-"}
                  </div>
                  <div className="text-[11px] text-text-secondary dark:text-gray-400">
                    {row.approximateLocation || "-"}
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

      {/* USER DETAIL MODAL */}
      <Modal
        isOpen={drawerUserId !== null}
        onClose={() => {
          setDrawerUserId(null);
          setDrawerData(null);
        }}
        closeOnBackdropClick={true}
        className="max-w-2xl"
        title={
          <div>
            <div className="text-base font-semibold text-text-primary dark:text-white">
              {drawerData?.profile.username || "User Details"}
            </div>
            {drawerData && (
              <p className="text-xs font-normal text-text-secondary dark:text-gray-400 mt-0.5">
                {drawerData.profile.role} · {drawerData.profile.email || "No email"}
              </p>
            )}
          </div>
        }
      >
        <div className="space-y-4">
          {/* Modal Tabs */}
          <div className="-mx-1 border-b border-gray-200 dark:border-gray-700 flex flex-wrap gap-5 text-xs font-semibold">
            {(
              [
                ["profile", "Profile"],
                ["sessions", `Active Sessions (${drawerData?.activeSessions.length ?? 0})`],
                ["history", "Login History"],
                ["security", "Security Activity"],
              ] as [DrawerTab, string][]
            ).map(([tabKey, label]) => (
              <button
                type="button"
                key={tabKey}
                onClick={() => setDrawerTab(tabKey)}
                className={`pb-2.5 border-b-2 transition-colors ${
                  drawerTab === tabKey
                    ? "border-primary text-primary"
                    : "border-transparent text-text-secondary hover:text-text-primary dark:text-gray-400"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Modal Body */}
          <div className="space-y-4">
            {drawerLoading || !drawerData ? (
              <div className="py-12 flex justify-center">
                <LoadingSpinner text="Loading user details..." />
              </div>
            ) : (
              <>
                {drawerTab === "profile" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                    <div className="p-3 rounded-xl border border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800">
                      <div className="text-xs text-text-secondary dark:text-gray-400">Username</div>
                      <div className="font-semibold text-text-primary dark:text-white mt-0.5">
                        {drawerData.profile.username}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl border border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800">
                      <div className="text-xs text-text-secondary dark:text-gray-400">Role</div>
                      <div className="font-semibold text-text-primary dark:text-white mt-0.5">
                        {drawerData.profile.role}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl border border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800">
                      <div className="text-xs text-text-secondary dark:text-gray-400">Email</div>
                      <div className="font-medium text-text-primary dark:text-white mt-0.5">
                        {drawerData.profile.email || "-"}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl border border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800">
                      <div className="text-xs text-text-secondary dark:text-gray-400">
                        Account Status
                      </div>
                      <div className="mt-1">
                        <StatusBadge
                          status={drawerData.profile.isActive ? "ACTIVE" : "SUSPENDED"}
                          customText={drawerData.profile.isActive ? "Active" : "Disabled"}
                        />
                      </div>
                    </div>
                    <div className="p-3 rounded-xl border border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800">
                      <div className="text-xs text-text-secondary dark:text-gray-400">
                        2FA Enabled
                      </div>
                      <div className="mt-1">
                        <StatusBadge
                          status={drawerData.profile.twoFactorEnabled ? "ACTIVE" : "DRAFT"}
                          customText={drawerData.profile.twoFactorEnabled ? "Enabled" : "Disabled"}
                        />
                      </div>
                    </div>
                    <div className="p-3 rounded-xl border border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800">
                      <div className="text-xs text-text-secondary dark:text-gray-400">
                        Last Login
                      </div>
                      <div className="font-medium text-text-primary dark:text-white mt-0.5 text-xs">
                        {formatDateTime(drawerData.profile.lastLogin)}
                      </div>
                    </div>
                  </div>
                )}

                {drawerTab === "sessions" && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-text-secondary dark:text-gray-400">
                        Full observed IP is shown inside this authorized Admin modal.
                      </span>
                      {drawerData.activeSessions.length > 0 && (
                        <Button
                          variant="danger"
                          size="sm"
                          leftIcon={<LogOut size={13} />}
                          onClick={() =>
                            openRevokeModal({
                              mode: "all",
                              userId: drawerData.profile.id,
                              username: drawerData.profile.username,
                              sessionCount: drawerData.activeSessions.length,
                              includesSelf: drawerData.activeSessions.some(
                                (s) => s.isCurrentSession
                              ),
                            })
                          }
                        >
                          Force Logout All ({drawerData.activeSessions.length})
                        </Button>
                      )}
                    </div>

                    {drawerData.activeSessions.length === 0 ? (
                      <div className="py-10 text-center text-sm text-text-secondary dark:text-gray-400 border border-dashed border-gray-200 dark:border-gray-700 rounded-xl">
                        No active sessions for this user.
                      </div>
                    ) : (
                      drawerData.activeSessions.map((s) => (
                        <div
                          key={s.id}
                          className="p-3.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/60 dark:bg-gray-800/60 flex items-start justify-between gap-3"
                        >
                          <div className="space-y-1 text-xs">
                            <div className="flex flex-wrap items-center gap-2">
                              <DeviceIcon deviceClass={s.deviceClass} />
                              <span className="font-semibold text-sm text-text-primary dark:text-white">
                                {s.browser} on {s.os}
                              </span>
                              <StatusBadge status={s.status} />
                              {s.isCurrentSession && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-primary/10 text-primary">
                                  Current
                                </span>
                              )}
                            </div>
                            <div className="text-text-secondary dark:text-gray-300">
                              IP:{" "}
                              <span className="font-mono text-text-primary dark:text-gray-200">
                                {s.ipAddress || s.maskedIp}
                              </span>{" "}
                              · {s.approximateLocation}
                            </div>
                            <div className="text-text-secondary dark:text-gray-400">
                              Logged in: {formatDateTime(s.createdAt)} · Last active:{" "}
                              {formatRelativeTime(s.lastActivityAt)}
                            </div>
                            <div className="text-gray-400">
                              Expires: {formatDateTime(s.expiresAt)}
                            </div>
                          </div>

                          <Button
                            variant="danger"
                            size="xs"
                            leftIcon={<LogOut size={12} />}
                            onClick={() =>
                              openRevokeModal({
                                mode: "single",
                                session: s,
                                sessionCount: 1,
                                includesSelf: s.isCurrentSession,
                              })
                            }
                          >
                            Force Logout
                          </Button>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {drawerTab === "history" && (
                  <div className="space-y-2.5">
                    {drawerData.loginHistory.length === 0 ? (
                      <div className="py-10 text-center text-sm text-text-secondary dark:text-gray-400">
                        No login history recorded yet.
                      </div>
                    ) : (
                      drawerData.loginHistory.map((h) => (
                        <div
                          key={h.id}
                          className="p-3 rounded-xl border border-gray-200 dark:border-gray-700 text-xs flex items-start justify-between gap-2"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <StatusBadge
                                status={getEventBadgeStatus(h.eventType)}
                                customText={h.eventType.replace(/_/g, " ")}
                              />
                              <span className="text-text-secondary dark:text-gray-400">
                                {formatDateTime(h.createdAt)}
                              </span>
                            </div>
                            <div className="text-text-primary dark:text-gray-300">
                              {h.browser} / {h.os} ·{" "}
                              <span className="font-mono">{h.ipAddress || h.maskedIp}</span> ·{" "}
                              {h.approximateLocation}
                            </div>
                            {(h.actor || h.reason) && (
                              <div className="text-text-secondary dark:text-gray-400">
                                {h.actor ? `Actor: ${h.actor}` : ""}{" "}
                                {h.reason ? `· Reason: ${h.reason}` : ""}
                              </div>
                            )}
                          </div>
                          <span className="font-mono text-[10px] text-gray-400 shrink-0">
                            {h.correlationId ? h.correlationId.slice(0, 8) : "-"}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {drawerTab === "security" && (
                  <div className="space-y-2.5">
                    {drawerData.securityActivity.length === 0 ? (
                      <div className="py-10 text-center text-sm text-text-secondary dark:text-gray-400">
                        No security events (revocations, password changes, or disable actions) recorded yet.
                      </div>
                    ) : (
                      drawerData.securityActivity.map((ev) => (
                        <div
                          key={ev.id}
                          className="p-3 rounded-xl border border-gray-200 dark:border-gray-700 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <StatusBadge
                              status={getEventBadgeStatus(ev.eventType)}
                              customText={ev.eventType.replace(/_/g, " ")}
                            />
                            <span className="text-text-secondary dark:text-gray-400">
                              {formatDateTime(ev.createdAt)}
                            </span>
                          </div>
                          <div className="text-text-primary dark:text-gray-300">
                            Actor: <strong>{ev.actor || "System"}</strong> · Outcome:{" "}
                            {ev.outcome}
                          </div>
                          {ev.reason && (
                            <div className="text-text-secondary dark:text-gray-400">
                              Reason: {ev.reason}
                            </div>
                          )}
                          <div className="text-[11px] text-gray-400 font-mono">
                            IP: {ev.ipAddress || ev.maskedIp} · Ref: {ev.correlationId}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </Modal>

      {/* FORCE LOGOUT CONFIRMATION MODAL */}
      <Modal
        isOpen={Boolean(confirmModal)}
        onClose={() => setConfirmModal(null)}
        title={
          <span className="flex items-center gap-2 text-red-600 dark:text-red-400">
            <ShieldAlert size={18} />
            <span>
              {confirmModal?.mode === "single"
                ? "Confirm Force Logout"
                : confirmModal?.mode === "all"
                ? "Confirm Force Logout All"
                : "Confirm Bulk Force Logout"}
            </span>
          </span>
        }
        className="max-w-md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setConfirmModal(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              leftIcon={<LogOut size={14} />}
              isLoading={isRevoking}
              disabled={isRevoking || Boolean(confirmModal?.includesSelf && !confirmSelfChecked)}
              onClick={executeRevocation}
            >
              Force Logout
            </Button>
          </div>
        }
      >
        {confirmModal && (
          <div className="space-y-4 text-sm">
            {confirmModal.mode === "single" && confirmModal.session && (
              <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 space-y-1 text-xs">
                <div>
                  <strong>User:</strong> {confirmModal.session.username} ({confirmModal.session.role})
                </div>
                <div>
                  <strong>Device:</strong> {confirmModal.session.browser} on{" "}
                  {confirmModal.session.os} ({confirmModal.session.deviceClass})
                </div>
                <div>
                  <strong>IP / Location:</strong>{" "}
                  {confirmModal.session.ipAddress || confirmModal.session.maskedIp} ·{" "}
                  {confirmModal.session.approximateLocation}
                </div>
              </div>
            )}

            {confirmModal.mode === "all" && (
              <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs text-text-secondary dark:text-gray-300">
                This will immediately terminate all{" "}
                <strong className="text-text-primary dark:text-white">
                  {confirmModal.sessionCount}
                </strong>{" "}
                active session(s), refresh tokens, and open WebSockets for{" "}
                <strong className="text-text-primary dark:text-white">
                  {confirmModal.username}
                </strong>
                .
              </div>
            )}

            {confirmModal.mode === "bulk" && (
              <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs text-text-secondary dark:text-gray-300">
                This will immediately terminate{" "}
                <strong className="text-text-primary dark:text-white">
                  {confirmModal.sessionCount}
                </strong>{" "}
                selected session(s), revoke their refresh tokens, and disconnect active WebSockets.
              </div>
            )}

            {confirmModal.includesSelf && (
              <div className="p-3 rounded-xl border border-red-300 bg-red-50 dark:bg-red-900/20 dark:border-red-800 text-xs text-red-700 dark:text-red-300 space-y-2">
                <div className="font-semibold flex items-center gap-1.5">
                  <AlertTriangle size={14} />
                  <span>Warning: Includes Your Current Session</span>
                </div>
                <p>Proceeding will immediately log you out of this browser tab as well.</p>
                <label className="flex items-center gap-2 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmSelfChecked}
                    onChange={(e) => setConfirmSelfChecked(e.target.checked)}
                    className="rounded border-red-400 text-red-600 focus:ring-red-500"
                  />
                  <span>I understand and want to revoke my own current session</span>
                </label>
              </div>
            )}

            <Input
              label="Reason (optional — recorded in Audit Log)"
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
              maxLength={255}
              placeholder="e.g., Suspicious login, device lost, role change..."
            />
          </div>
        )}
      </Modal>
    </div>
  );
};

export default AdminSessionControl;
