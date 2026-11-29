import React, { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Eye, RefreshCw, ShieldCheck } from "lucide-react";
import { toast } from "react-toastify";
import Button from "../../../components/ui/Button";
import Input from "../../../components/ui/Input";
import Select from "../../../components/ui/Select";
import LoadingSpinner from "../../../components/ui/LoadingSpinner";
import { AuditEventDetailModal } from "../../../components/modals/Governance";
import {
  GOVERNED_ENTITY_OPTIONS,
  getGovernanceAuditEventsApi,
  type GovernanceAuditEventDto,
} from "../../../api/governanceApi/governanceApi";
import {
  StatusBadge,
  extractApiError,
  formatDateTime,
  getEntityLabel,
} from "../governanceUiHelpers";

interface AuditLogTabProps {
  selectedClientId: number | null;
}

export const AuditLogTab: React.FC<AuditLogTabProps> = ({ selectedClientId }) => {
  const [events, setEvents] = useState<GovernanceAuditEventDto[]>([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const [search, setSearch] = useState("");
  const [entityFilter, setEntityFilter] = useState("");
  const [decisionFilter, setDecisionFilter] = useState("");
  const [inspectEvent, setInspectEvent] = useState<GovernanceAuditEventDto | null>(null);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, any> = { page, page_size: pageSize };
      if (selectedClientId) params.client = selectedClientId;
      if (search.trim()) params.search = search.trim();
      if (entityFilter) params.entityType = entityFilter;
      if (decisionFilter) params.decision = decisionFilter;
      const res = await getGovernanceAuditEventsApi(params);
      setEvents(res.results || []);
      setCount(res.count || 0);
    } catch (err) {
      toast.error(extractApiError(err, "Failed to load audit events"));
    } finally {
      setLoading(false);
    }
  }, [page, selectedClientId, search, entityFilter, decisionFilter]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const totalPages = Math.max(1, Math.ceil(count / pageSize));

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-gray-900 dark:text-white flex items-center gap-2">
              <ShieldCheck size={16} className="text-primary" /> Immutable Governance Audit Log
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Append-only compliance ledger with automatic OTP, secret, and token redaction.
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={loadEvents}>
            <RefreshCw size={14} />
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input
            placeholder="Search actor, action, target ID, reason..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <Select
            value={entityFilter}
            onChange={(val) => {
              setEntityFilter(val);
              setPage(1);
            }}
            options={[{ value: "", label: "All Rule Types" }, ...GOVERNED_ENTITY_OPTIONS]}
          />
          <Select
            value={decisionFilter}
            onChange={(val) => {
              setDecisionFilter(val);
              setPage(1);
            }}
            options={[
              { value: "", label: "All Decisions" },
              { value: "ALLOW", label: "Allow" },
              { value: "DENY", label: "Deny" },
              { value: "INFO", label: "Info" },
            ]}
          />
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
        {loading ? (
          <div className="py-12 flex justify-center">
            <LoadingSpinner />
          </div>
        ) : events.length === 0 ? (
          <div className="py-12 text-center text-xs text-gray-500">
            No audit events recorded for the current filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700 text-xs">
              <thead className="bg-gray-50 dark:bg-gray-900/50 text-gray-600 dark:text-gray-300 uppercase">
                <tr>
                  <th className="px-3 py-2 text-left">Timestamp</th>
                  <th className="px-3 py-2 text-left">Actor</th>
                  <th className="px-3 py-2 text-left">Action</th>
                  <th className="px-3 py-2 text-left">Target</th>
                  <th className="px-3 py-2 text-left">Decision</th>
                  <th className="px-3 py-2 text-left">Hashes</th>
                  <th className="px-3 py-2 text-left">Reason</th>
                  <th className="px-3 py-2 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700/60">
                {events.map((ev) => (
                  <tr key={ev.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/30">
                    <td className="px-3 py-2 whitespace-nowrap text-gray-500">
                      {formatDateTime(ev.timestamp)}
                    </td>
                    <td className="px-3 py-2">
                      <div className="font-medium text-gray-900 dark:text-white">
                        {ev.actorUsername || "system"}
                      </div>
                      <div className="text-[10px] text-gray-500">
                        {ev.actorRole} {ev.sourceIP ? `· ${ev.sourceIP}` : ""}
                      </div>
                    </td>
                    <td className="px-3 py-2 font-mono font-semibold text-gray-800 dark:text-gray-200">
                      {ev.action}
                    </td>
                    <td className="px-3 py-2">
                      <div>{getEntityLabel(ev.entityType)}</div>
                      <div className="text-[10px] font-mono text-gray-500">#{ev.targetId}</div>
                    </td>
                    <td className="px-3 py-2">
                      <StatusBadge status={ev.decision} />
                    </td>
                    <td className="px-3 py-2 font-mono text-[10px] text-gray-500">
                      {ev.oldHash ? ev.oldHash.slice(0, 8) : "-"} →{" "}
                      {ev.newHash ? ev.newHash.slice(0, 8) : "-"}
                    </td>
                    <td className="px-3 py-2 max-w-xs truncate text-gray-600 dark:text-gray-300">
                      {ev.reason || "-"}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <Button size="xs" variant="secondary" onClick={() => setInspectEvent(ev)}>
                        <Eye size={13} />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between px-4 py-2.5 border-t border-gray-200 dark:border-gray-700 text-xs text-gray-500">
          <span>
            Page {page} of {totalPages} ({count} events)
          </span>
          <div className="flex items-center gap-1">
            <Button
              size="xs"
              variant="secondary"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={14} />
            </Button>
            <Button
              size="xs"
              variant="secondary"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <ChevronRight size={14} />
            </Button>
          </div>
        </div>
      </div>

      <AuditEventDetailModal
        isOpen={Boolean(inspectEvent)}
        onClose={() => setInspectEvent(null)}
        event={inspectEvent}
      />
    </div>
  );
};
