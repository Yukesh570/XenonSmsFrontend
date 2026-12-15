import React, { useEffect, useState } from "react";
import { LogOut, Monitor, Smartphone, Tablet, Terminal } from "lucide-react";
import {
  getAdminUserLoginHistoryApi,
  getAdminUserSecurityActivityApi,
  type AdminSessionRecord,
  type AdminUserSessionsDetailResponse,
  type SessionAuditRecord,
} from "../../../api/sessionControlApi/sessionControlApi";
import { formatDateTime } from "../../../helper/dateFormatter";
import Modal from "../../ui/Modal";
import Button from "../../ui/Button";
import Input from "../../ui/Input";
import LoadingSpinner from "../../ui/LoadingSpinner";
import ModalDataTable from "../../ui/ModalDataTable";
import { StatusBadge } from "../../ui/StatusBadge";
import { Tabs } from "../../ui/Tabs";
import ContextMenu, { type ContextMenuItem } from "../../ui/ContextMenu";

export type DrawerTab = "profile" | "sessions" | "history" | "security";

export interface ConfirmModalTrigger {
  mode: "single" | "all" | "bulk";
  session?: AdminSessionRecord;
  userId?: number;
  username?: string;
  sessionIds?: string[];
  sessionCount: number;
  includesSelf: boolean;
}

interface UserSessionDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  drawerData: AdminUserSessionsDetailResponse | null;
  drawerLoading: boolean;
  drawerTab: DrawerTab;
  onTabChange: (tab: DrawerTab) => void;
  onOpenRevokeModal: (state: ConfirmModalTrigger) => void;
  formatRelativeTime: (iso?: string | null) => string;
}

const DeviceIcon: React.FC<{ deviceClass?: string }> = ({ deviceClass }) => {
  switch ((deviceClass || "").toUpperCase()) {
    case "MOBILE":
      return <Smartphone size={14} className="text-gray-500 shrink-0" />;
    case "TABLET":
      return <Tablet size={14} className="text-gray-500 shrink-0" />;
    case "API":
      return <Terminal size={14} className="text-gray-500 shrink-0" />;
    default:
      return <Monitor size={14} className="text-gray-500 shrink-0" />;
  }
};

export const UserSessionDetailModal: React.FC<UserSessionDetailModalProps> = ({
  isOpen,
  onClose,
  drawerData,
  drawerLoading,
  drawerTab,
  onTabChange,
  onOpenRevokeModal,
  formatRelativeTime,
}) => {
  const [historySort, setHistorySort] = useState<{ key: string; direction: "asc" | "desc" } | null>(
    null
  );
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPageSize, setHistoryPageSize] = useState(10);
  const [historyRows, setHistoryRows] = useState<SessionAuditRecord[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(false);

  const [securityPage, setSecurityPage] = useState(1);
  const [securityPageSize, setSecurityPageSize] = useState(10);
  const [securityRows, setSecurityRows] = useState<SessionAuditRecord[]>([]);
  const [securityTotal, setSecurityTotal] = useState(0);
  const [securityLoading, setSecurityLoading] = useState(false);
  const [sessionMenuPos, setSessionMenuPos] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [selectedSession, setSelectedSession] =
    useState<AdminSessionRecord | null>(null);

  const targetUserId = drawerData?.profile?.id;

  // Reset pagination/sort when opening for a different user
  useEffect(() => {
    setHistoryPage(1);
    setSecurityPage(1);
    setHistorySort(null);
  }, [targetUserId]);

  const orderingFieldMap: Record<string, string> = {
    eventType: "eventType",
    browser: "browser",
    actor: "actor__username",
    outcome: "outcome",
    createdAt: "createdAt",
  };

  const orderingParam = historySort
    ? `${historySort.direction === "desc" ? "-" : ""}${orderingFieldMap[historySort.key] || historySort.key}`
    : "-createdAt";

  useEffect(() => {
    if (!isOpen || !targetUserId || drawerTab !== "history") return;
    let cancelled = false;
    setHistoryLoading(true);
    getAdminUserLoginHistoryApi(targetUserId, {
      page: historyPage,
      page_size: historyPageSize,
      ordering: orderingParam,
    })
      .then((res) => {
        if (cancelled) return;
        setHistoryRows(res.results || []);
        setHistoryTotal(res.count || 0);
      })
      .catch(() => {
        if (cancelled) return;
        setHistoryRows([]);
        setHistoryTotal(0);
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, targetUserId, drawerTab, historyPage, historyPageSize, orderingParam]);

  useEffect(() => {
    if (!isOpen || !targetUserId || drawerTab !== "security") return;
    let cancelled = false;
    setSecurityLoading(true);
    getAdminUserSecurityActivityApi(targetUserId, {
      page: securityPage,
      page_size: securityPageSize,
      ordering: orderingParam,
    })
      .then((res) => {
        if (cancelled) return;
        setSecurityRows(res.results || []);
        setSecurityTotal(res.count || 0);
      })
      .catch(() => {
        if (cancelled) return;
        setSecurityRows([]);
        setSecurityTotal(0);
      })
      .finally(() => {
        if (!cancelled) setSecurityLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, targetUserId, drawerTab, securityPage, securityPageSize, orderingParam]);

  const modalTabs = [
    { id: "profile" as DrawerTab, label: "Profile" },
    {
      id: "sessions" as DrawerTab,
      label: "Active Sessions",
      badge: drawerData?.activeSessions.length ?? 0,
    },
    { id: "history" as DrawerTab, label: "Login History" },
    { id: "security" as DrawerTab, label: "Security Activity" },
  ];

  const loginHistoryKeys = ["sn", "eventType", "browser", "ipAddress", "reason", "createdAt"];
  const securityKeys = ["sn", "eventType", "actor", "outcome", "reason", "ipAddress", "createdAt"];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      closeOnBackdropClick={true}
      className="max-w-5xl"
      title={drawerData ? `User Details — ${drawerData.profile.username}` : "User Details"}
    >
      <div className="space-y-4">
        <Tabs<DrawerTab>
          tabs={modalTabs}
          activeTab={drawerTab}
          onChange={(t) => {
            setHistorySort(null);
            onTabChange(t);
          }}
          variant="line"
          size="sm"
        />

        <div className="space-y-4">
          {drawerLoading || !drawerData ? (
            <div className="py-12 flex justify-center">
              <LoadingSpinner text="Loading user details..." />
            </div>
          ) : (
            <>
              {drawerTab === "profile" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="First Name"
                    value={
                      (drawerData.profile as any).firstName ||
                      (drawerData.profile as any).first_name ||
                      "-"
                    }
                    disabled
                  />
                  <Input
                    label="Last Name"
                    value={
                      (drawerData.profile as any).lastName ||
                      (drawerData.profile as any).last_name ||
                      "-"
                    }
                    disabled
                  />
                  <Input label="Username" value={drawerData.profile.username || "-"} disabled />
                  <Input label="Role" value={drawerData.profile.role || "-"} disabled />
                  <Input label="Email" value={drawerData.profile.email || "-"} disabled />
                  <Input
                    label="Account Status"
                    value={drawerData.profile.isActive ? "Active" : "Disabled"}
                    disabled
                  />
                  <Input
                    label="2FA Enabled"
                    value={drawerData.profile.twoFactorEnabled ? "Enabled" : "Disabled"}
                    disabled
                  />
                  <Input
                    label="Last Login"
                    value={formatDateTime(drawerData.profile.lastLogin) || "-"}
                    disabled
                  />
                </div>
              )}

              {drawerTab === "sessions" && (
                <ModalDataTable
                  data={drawerData.activeSessions}
                  headers={["S.N.", "Device / OS", "IP / Location", "Logged In", "Last Active", "Status"]}
                  columnKeys={["sn", "device", "ip", "createdAt", "lastActivityAt", "status"]}
                  storageKey="admin_session_modal_active_sessions"
                  serverSide={false}
                  emptyMessage="No active sessions for this user."
                  headerActions={
                    drawerData.activeSessions.length > 0 ? (
                      <Button
                        variant="secondary"
                        size="xs"
                        className="text-red-600 border-red-200 hover:bg-red-50 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-900/20"
                        leftIcon={<LogOut size={12} />}
                        onClick={() =>
                          onOpenRevokeModal({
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
                    ) : undefined
                  }
                  renderRow={(s: AdminSessionRecord, idx: number) => (
                    <tr
                      key={s.id}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setSelectedSession(s);
                        setSessionMenuPos({ x: e.clientX, y: e.clientY });
                      }}
                      className="hover:bg-gray-50 dark:hover:bg-gray-700/50 cursor-context-menu"
                    >
                      <td className="px-3 py-2.5 text-xs text-text-secondary dark:text-gray-400 whitespace-nowrap">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-2.5 text-xs whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <DeviceIcon deviceClass={s.deviceClass} />
                          <span className="font-medium text-text-primary dark:text-white">
                            {s.browser} · {s.os}
                          </span>
                          {s.isCurrentSession && (
                            <span className="text-[11px] text-text-secondary dark:text-gray-400">
                              (You)
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-xs whitespace-nowrap">
                        <div className="font-mono text-text-primary dark:text-gray-200">
                          {s.ipAddress || s.maskedIp}
                        </div>
                        <div className="text-[11px] text-text-secondary dark:text-gray-400">
                          {s.approximateLocation}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-text-secondary dark:text-gray-400 whitespace-nowrap">
                        {formatDateTime(s.createdAt)}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-text-secondary dark:text-gray-400 whitespace-nowrap">
                        {formatRelativeTime(s.lastActivityAt)}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <StatusBadge status={s.status} />
                      </td>
                    </tr>
                  )}
                />
              )}

              {drawerTab === "history" && (
                <ModalDataTable
                  data={historyRows}
                  headers={["S.N.", "Event", "Device / OS", "IP / Location", "Reason", "Timestamp"]}
                  columnKeys={loginHistoryKeys}
                  storageKey="admin_session_modal_login_history"
                  serverSide={true}
                  isLoading={historyLoading}
                  totalItems={historyTotal}
                  currentPage={historyPage}
                  rowsPerPage={historyPageSize}
                  onPageChange={setHistoryPage}
                  onRowsPerPageChange={(rows) => {
                    setHistoryPageSize(rows);
                    setHistoryPage(1);
                  }}
                  sortColumnIndex={
                    historySort ? loginHistoryKeys.indexOf(historySort.key) : null
                  }
                  sortDirection={historySort?.direction || null}
                  onSort={(colIdx) => {
                    const key = loginHistoryKeys[colIdx];
                    if (!key || !orderingFieldMap[key]) return;
                    setHistoryPage(1);
                    setHistorySort((prev) =>
                      prev?.key === key
                        ? { key, direction: prev.direction === "asc" ? "desc" : "asc" }
                        : { key, direction: "desc" }
                    );
                  }}
                  emptyMessage="No login history recorded yet."
                  renderRow={(ev: SessionAuditRecord, idx: number) => (
                    <tr key={ev.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                      <td className="px-3 py-2.5 text-xs text-text-secondary dark:text-gray-400 whitespace-nowrap">
                        {(historyPage - 1) * historyPageSize + idx + 1}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <StatusBadge status={ev.eventType} />
                      </td>
                      <td className="px-3 py-2.5 text-xs text-text-secondary dark:text-gray-300 whitespace-nowrap">
                        {ev.browser || "-"} / {ev.os || "-"}
                      </td>
                      <td className="px-3 py-2.5 text-xs whitespace-nowrap">
                        <div className="font-mono text-text-primary dark:text-gray-200">
                          {ev.ipAddress || ev.maskedIp || "-"}
                        </div>
                        <div className="text-[11px] text-text-secondary dark:text-gray-400">
                          {ev.approximateLocation || "-"}
                        </div>
                      </td>
                      <td
                        className="px-3 py-2.5 text-xs text-text-secondary dark:text-gray-300 max-w-[180px] truncate"
                        title={ev.reason}
                      >
                        {ev.reason || "-"}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-text-secondary dark:text-gray-400 whitespace-nowrap">
                        {formatDateTime(ev.createdAt)}
                      </td>
                    </tr>
                  )}
                />
              )}

              {drawerTab === "security" && (
                <ModalDataTable
                  data={securityRows}
                  headers={["S.N.", "Event", "Actor", "Outcome", "Reason", "IP", "Timestamp"]}
                  columnKeys={securityKeys}
                  storageKey="admin_session_modal_security_activity"
                  serverSide={true}
                  isLoading={securityLoading}
                  totalItems={securityTotal}
                  currentPage={securityPage}
                  rowsPerPage={securityPageSize}
                  onPageChange={setSecurityPage}
                  onRowsPerPageChange={(rows) => {
                    setSecurityPageSize(rows);
                    setSecurityPage(1);
                  }}
                  sortColumnIndex={
                    historySort ? securityKeys.indexOf(historySort.key) : null
                  }
                  sortDirection={historySort?.direction || null}
                  onSort={(colIdx) => {
                    const key = securityKeys[colIdx];
                    if (!key || !orderingFieldMap[key]) return;
                    setSecurityPage(1);
                    setHistorySort((prev) =>
                      prev?.key === key
                        ? { key, direction: prev.direction === "asc" ? "desc" : "asc" }
                        : { key, direction: "desc" }
                    );
                  }}
                  emptyMessage="No security revocation activity recorded yet."
                  renderRow={(ev: SessionAuditRecord, idx: number) => (
                    <tr key={ev.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                      <td className="px-3 py-2.5 text-xs text-text-secondary dark:text-gray-400 whitespace-nowrap">
                        {(securityPage - 1) * securityPageSize + idx + 1}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <StatusBadge status={ev.eventType} />
                      </td>
                      <td className="px-3 py-2.5 text-xs font-medium text-text-primary dark:text-white whitespace-nowrap">
                        {ev.actor || "System"}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-text-secondary dark:text-gray-300 whitespace-nowrap">
                        {ev.outcome || "-"}
                      </td>
                      <td
                        className="px-3 py-2.5 text-xs text-text-secondary dark:text-gray-300 max-w-[180px] truncate"
                        title={ev.reason}
                      >
                        {ev.reason || "-"}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-xs text-text-secondary dark:text-gray-400 whitespace-nowrap">
                        {ev.ipAddress || ev.maskedIp || "-"}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-text-secondary dark:text-gray-400 whitespace-nowrap">
                        {formatDateTime(ev.createdAt)}
                      </td>
                    </tr>
                  )}
                />
              )}
            </>
          )}
        </div>
      </div>
      <ContextMenu
        position={sessionMenuPos}
        onClose={() => setSessionMenuPos(null)}
        items={
          selectedSession
            ? ([
                {
                  label: "Force Logout",
                  icon: <LogOut size={14} />,
                  variant: "danger",
                  onClick: () => {
                    onOpenRevokeModal({
                      mode: "single",
                      session: selectedSession,
                      sessionCount: 1,
                      includesSelf: selectedSession.isCurrentSession,
                    });
                    setSessionMenuPos(null);
                  },
                },
              ] as ContextMenuItem[])
            : []
        }
      />
    </Modal>
  );
};
