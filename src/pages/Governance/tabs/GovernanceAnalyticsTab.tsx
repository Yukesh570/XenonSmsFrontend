import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  RefreshCw,
  Server,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { toast } from "react-toastify";
import Button from "../../../components/ui/Button";
import Select from "../../../components/ui/Select";
import LoadingSpinner from "../../../components/ui/LoadingSpinner";
import {
  getGovernanceAnalyticsApi,
  type GovernanceAnalyticsDto,
} from "../../../api/governanceApi/governanceApi";
import {
  RiskBadge,
  extractApiError,
  formatDateTime,
} from "../governanceUiHelpers";

interface GovernanceAnalyticsTabProps {
  selectedClientId: number | null;
}

const WINDOW_OPTIONS = [
  { value: "1", label: "Last 24 Hours" },
  { value: "7", label: "Last 7 Days" },
  { value: "30", label: "Last 30 Days" },
  { value: "90", label: "Last 90 Days" },
];

const formatLatencyMs = (us: number): string => {
  if (!us || us <= 0) return "0 ms";
  const ms = us / 1000;
  if (ms < 0.1) return "< 0.1 ms";
  return `${ms.toFixed(1)} ms`;
};

const RISK_ORDER = ["LOW", "HIGH"] as const;
const RISK_BAR_COLORS: Record<string, string> = {
  LOW: "bg-emerald-500",
  HIGH: "bg-orange-500",
};

export const GovernanceAnalyticsTab: React.FC<GovernanceAnalyticsTabProps> = ({
  selectedClientId,
}) => {
  const [days, setDays] = useState("7");
  const [data, setData] = useState<GovernanceAnalyticsDto | null>(null);
  const [loading, setLoading] = useState(false);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getGovernanceAnalyticsApi({
        days: Number(days),
        ...(selectedClientId ? { client: selectedClientId } : {}),
      });
      setData(res);
    } catch (err) {
      toast.error(extractApiError(err, "Failed to load governance analytics"));
    } finally {
      setLoading(false);
    }
  }, [days, selectedClientId]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const securityTotal = data
    ? data.governance.versionConflicts +
      data.governance.tamperDetections +
      data.governance.unauthorizedAttempts
    : 0;

  const totalRiskRequests = data
    ? Object.values(data.governance.requestsByRisk).reduce((acc, v) => acc + v, 0)
    : 0;

  const bulkPassRate =
    data && data.bulkOperations.totalRows > 0
      ? Math.round((data.bulkOperations.validRows / data.bulkOperations.totalRows) * 100)
      : null;

  const counters = data?.cacheAndRuntime.counters || {};
  const senderAllowed = counters["sender_filter:allowed_total"] ?? 0;
  const senderRejected = counters["sender_filter:rejected_total"] ?? 0;
  const cacheHits = counters["sender_filter:cache_hit_total"] ?? 0;
  const cacheMisses = counters["sender_filter:cache_miss_total"] ?? 0;
  const cacheTotal = cacheHits + cacheMisses;
  const cacheHitRate =
    cacheTotal > 0 ? `${((cacheHits / cacheTotal) * 100).toFixed(1)}%` : "-";
  const filterMatched = counters["message_filter:matched_total"] ?? 0;
  const filterRejected = counters["message_filter:rejected_total"] ?? 0;

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-gray-900 dark:text-white flex items-center gap-2">
            <BarChart3 size={16} className="text-primary" /> Operational & Governance Overview
          </h3>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Approval throughput, security blocks, bulk import quality, and live SMS rule-engine health.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-40">
            <Select value={days} onChange={setDays} options={WINDOW_OPTIONS} />
          </div>
          <Button size="sm" variant="secondary" onClick={loadAnalytics}>
            <RefreshCw size={14} />
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="py-12 flex justify-center">
          <LoadingSpinner />
        </div>
      ) : !data ? null : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                  Pending Approvals
                </span>
                <Clock size={15} className="text-amber-500" />
              </div>
              <div className="mt-2 text-2xl font-bold text-gray-900 dark:text-white">
                {data.governance.pendingApprovalTotal}
              </div>
              <div className="mt-1 text-[11px] text-gray-400">Awaiting review</div>
            </div>

            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                  Activated ({data.windowDays}d)
                </span>
                <CheckCircle2 size={15} className="text-emerald-500" />
              </div>
              <div className="mt-2 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                {data.governance.activationsSucceeded}
              </div>
              <div className="mt-1 text-[11px] text-gray-400">Changes pushed live</div>
            </div>

            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                  Security Blocks
                </span>
                <ShieldAlert
                  size={15}
                  className={securityTotal > 0 ? "text-red-500" : "text-emerald-500"}
                />
              </div>
              <div
                className={`mt-2 text-2xl font-bold ${
                  securityTotal > 0
                    ? "text-red-600 dark:text-red-400"
                    : "text-gray-900 dark:text-white"
                }`}
              >
                {securityTotal}
              </div>
              <div className="mt-1 text-[11px] text-gray-400">
                {securityTotal === 0
                  ? "No conflicts or tampers"
                  : `${data.governance.versionConflicts} conflicts · ${data.governance.tamperDetections} tampers · ${data.governance.unauthorizedAttempts} denied`}
              </div>
            </div>

            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                  Emergency Disables
                </span>
                <AlertTriangle
                  size={15}
                  className={
                    data.governance.emergencyDisables > 0 ? "text-rose-500" : "text-gray-400"
                  }
                />
              </div>
              <div
                className={`mt-2 text-2xl font-bold ${
                  data.governance.emergencyDisables > 0
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-gray-900 dark:text-white"
                }`}
              >
                {data.governance.emergencyDisables}
              </div>
              <div className="mt-1 text-[11px] text-gray-400">Break-glass overrides</div>
            </div>

            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                  Transform Latency (p95)
                </span>
                <Activity size={15} className="text-primary" />
              </div>
              <div className="mt-2 text-2xl font-bold text-gray-900 dark:text-white">
                {formatLatencyMs(data.vendorTransformation.latencyUs.p95)}
              </div>
              <div className="mt-1 text-[11px] text-gray-400">
                Median {formatLatencyMs(data.vendorTransformation.latencyUs.p50)} · p99{" "}
                {formatLatencyMs(data.vendorTransformation.latencyUs.p99)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5 space-y-5 text-xs">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-gray-900 dark:text-white">
                  Governance Activity
                </h4>
                <span className="text-[11px] text-gray-400">
                  {totalRiskRequests} total request{totalRiskRequests === 1 ? "" : "s"}
                </span>
              </div>

              <div className="space-y-2.5">
                {totalRiskRequests === 0 ? (
                  <p className="text-gray-400 italic">No change requests in this window.</p>
                ) : (
                  RISK_ORDER.filter((lvl) => (data.governance.requestsByRisk[lvl] || 0) > 0).map(
                    (lvl) => {
                      const count = data.governance.requestsByRisk[lvl] || 0;
                      const pct = Math.max(4, Math.round((count / totalRiskRequests) * 100));
                      return (
                        <div key={lvl} className="space-y-1">
                          <div className="flex items-center justify-between">
                            <RiskBadge risk={lvl} />
                            <span className="font-mono font-semibold text-gray-800 dark:text-gray-200">
                              {count}
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-gray-100 dark:bg-gray-700 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${RISK_BAR_COLORS[lvl]}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    }
                  )
                )}
              </div>

              <div className="pt-4 border-t border-gray-100 dark:border-gray-700/80 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
                    <FileSpreadsheet size={14} className="text-primary" /> Bulk Import Quality
                  </span>
                  {bulkPassRate !== null && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300">
                      {bulkPassRate}% valid rows
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-gray-50 dark:bg-gray-900/50 py-2.5">
                    <div className="text-base font-bold text-gray-900 dark:text-white">
                      {data.bulkOperations.totalJobs}
                    </div>
                    <div className="text-[11px] text-gray-500">Batches</div>
                  </div>
                  <div className="rounded-lg bg-gray-50 dark:bg-gray-900/50 py-2.5">
                    <div className="text-base font-bold text-emerald-600 dark:text-emerald-400">
                      {data.bulkOperations.validRows}
                    </div>
                    <div className="text-[11px] text-gray-500">Valid Rows</div>
                  </div>
                  <div className="rounded-lg bg-gray-50 dark:bg-gray-900/50 py-2.5">
                    <div
                      className={`text-base font-bold ${
                        data.bulkOperations.errorRows > 0
                          ? "text-red-600 dark:text-red-400"
                          : "text-gray-900 dark:text-white"
                      }`}
                    >
                      {data.bulkOperations.errorRows}
                    </div>
                    <div className="text-[11px] text-gray-500">Error Rows</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5 space-y-5 text-xs">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-gray-900 dark:text-white flex items-center gap-1.5">
                  <Server size={15} className="text-primary" /> Live Engine & Cache Health
                </h4>
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                    data.cacheAndRuntime.redisAvailable
                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                      : "bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-300"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      data.cacheAndRuntime.redisAvailable ? "bg-emerald-500" : "bg-gray-400"
                    }`}
                  />
                  {data.cacheAndRuntime.redisAvailable ? "Redis Connected" : "Redis Offline"}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-lg bg-gray-50 dark:bg-gray-900/50 p-3">
                  <div className="text-[11px] text-gray-500">Cache Hit Rate</div>
                  <div className="mt-1 text-lg font-bold text-gray-900 dark:text-white">
                    {cacheHitRate}
                  </div>
                  <div className="text-[10px] text-gray-400">
                    {cacheHits} hits · {cacheMisses} misses
                  </div>
                </div>

                <div className="rounded-lg bg-gray-50 dark:bg-gray-900/50 p-3">
                  <div className="text-[11px] text-gray-500">Sender Auth</div>
                  <div className="mt-1 text-lg font-bold text-gray-900 dark:text-white">
                    {senderAllowed}
                  </div>
                  <div className="text-[10px] text-gray-400">
                    Allowed · {senderRejected} blocked
                  </div>
                </div>

                <div className="rounded-lg bg-gray-50 dark:bg-gray-900/50 p-3">
                  <div className="text-[11px] text-gray-500">Filter Engine</div>
                  <div className="mt-1 text-lg font-bold text-gray-900 dark:text-white">
                    {filterMatched}
                  </div>
                  <div className="text-[10px] text-gray-400">
                    Matched · {filterRejected} rejected
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-gray-100 dark:border-gray-700/80">
                <div className="space-y-2">
                  <div className="font-semibold text-gray-800 dark:text-gray-200">
                    Sender Auth Rejections ({data.senderAuthorization.rejectedAuditTotal})
                  </div>
                  {data.senderAuthorization.topRejectionReasons.length === 0 ? (
                    <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 text-[11px]">
                      <ShieldCheck size={14} /> No rejections in window
                    </div>
                  ) : (
                    <div className="space-y-1">
                      {data.senderAuthorization.topRejectionReasons.slice(0, 5).map((r) => (
                        <div key={r.reasonCode} className="flex justify-between text-[11px]">
                          <span className="truncate mr-2 text-gray-600 dark:text-gray-300">
                            {r.reasonCode}
                          </span>
                          <span className="font-mono font-semibold">{r.count}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="font-semibold text-gray-800 dark:text-gray-200">
                    Vendor Exclusions ({data.vendorTransformation.exclusionTotal})
                  </div>
                  {data.vendorTransformation.topExcludedVendors.length === 0 ? (
                    <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 text-[11px]">
                      <ShieldCheck size={14} /> No vendor exclusions
                    </div>
                  ) : (
                    <div className="space-y-1">
                      {data.vendorTransformation.topExcludedVendors.slice(0, 5).map((v) => (
                        <div key={v.vendor} className="flex justify-between text-[11px]">
                          <span className="truncate mr-2 text-gray-600 dark:text-gray-300">
                            {v.vendor}
                          </span>
                          <span className="font-mono font-semibold">{v.count}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="text-[11px] text-gray-400 text-right">
            Last refreshed {formatDateTime(data.generatedAt)}
          </div>
        </div>
      )}
    </div>
  );
};
