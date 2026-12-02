import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ShieldAlert,
} from "lucide-react";
import Select from "../../../components/ui/Select";
import StatCard from "../../../components/ui/StatCard";
import LoadingSpinner from "../../../components/ui/LoadingSpinner";
import { StatusBadge } from "../../../components/ui/StatusBadge";
import {
  getGovernanceAnalyticsApi,
  type GovernanceAnalyticsDto,
} from "../../../api/governanceApi/governanceApi";
import {
  formatDateTime,
  notifyApiError,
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
      notifyApiError(err, "Failed to load governance analytics");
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm font-semibold text-text-primary dark:text-white">
          Metrics Summary
        </div>
        <div className="w-44">
          <Select value={days} onChange={setDays} options={WINDOW_OPTIONS} />
        </div>
      </div>

      {loading ? (
        <div className="py-12 flex justify-center">
          <LoadingSpinner />
        </div>
      ) : !data ? null : (
        <div className="space-y-4">
          {/* Standard Theme Stat Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <StatCard
              title="Pending Approvals"
              value={data.governance.pendingApprovalTotal}
              icon={<Clock />}
            />
            <StatCard
              title={`Activated (${data.windowDays}d)`}
              value={data.governance.activationsSucceeded}
              icon={<CheckCircle2 />}
            />
            <StatCard
              title="Security Blocks"
              value={securityTotal}
              icon={<ShieldAlert />}
            />
            <StatCard
              title="Emergency Disables"
              value={data.governance.emergencyDisables}
              icon={<AlertTriangle />}
            />
            <StatCard
              title="Transform Latency (p95)"
              value={formatLatencyMs(data.vendorTransformation.latencyUs.p95)}
              icon={<Activity />}
              trendText={`p50 ${formatLatencyMs(data.vendorTransformation.latencyUs.p50)}`}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Requests & Bulk Imports */}
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 space-y-5 shadow-sm">
              <div className="flex items-center justify-between border-b border-gray-200 dark:border-gray-700 pb-3">
                <h4 className="text-sm font-semibold text-text-primary dark:text-white">
                  Change Request Activity
                </h4>
                <span className="text-xs text-text-secondary dark:text-gray-400">
                  {totalRiskRequests} total
                </span>
              </div>

              <div className="space-y-3">
                {totalRiskRequests === 0 ? (
                  <p className="text-sm text-text-secondary dark:text-gray-400">
                    No change requests in this window.
                  </p>
                ) : (
                  RISK_ORDER.filter((lvl) => (data.governance.requestsByRisk[lvl] || 0) > 0).map(
                    (lvl) => {
                      const count = data.governance.requestsByRisk[lvl] || 0;
                      const pct = Math.max(4, Math.round((count / totalRiskRequests) * 100));
                      return (
                        <div key={lvl} className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <StatusBadge status={lvl} />
                            <span className="font-mono font-semibold text-text-primary dark:text-white">
                              {count} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-gray-100 dark:bg-gray-700 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                lvl === "HIGH" ? "bg-primary" : "bg-primary/60"
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    }
                  )
                )}
              </div>

              <div className="pt-4 border-t border-gray-200 dark:border-gray-700 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-text-primary dark:text-white">
                    Bulk Import Summary
                  </span>
                  {bulkPassRate !== null && (
                    <span className="text-xs font-medium text-text-secondary dark:text-gray-400">
                      {bulkPassRate}% valid rows
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-lg bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 py-3">
                    <div className="text-lg font-bold text-text-primary dark:text-white">
                      {data.bulkOperations.totalJobs}
                    </div>
                    <div className="text-xs text-text-secondary dark:text-gray-400">Batches</div>
                  </div>
                  <div className="rounded-lg bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 py-3">
                    <div className="text-lg font-bold text-text-primary dark:text-white">
                      {data.bulkOperations.validRows}
                    </div>
                    <div className="text-xs text-text-secondary dark:text-gray-400">Valid Rows</div>
                  </div>
                  <div className="rounded-lg bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 py-3">
                    <div className="text-lg font-bold text-text-primary dark:text-white">
                      {data.bulkOperations.errorRows}
                    </div>
                    <div className="text-xs text-text-secondary dark:text-gray-400">Error Rows</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Engine & Cache */}
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 space-y-5 shadow-sm">
              <div className="flex items-center justify-between border-b border-gray-200 dark:border-gray-700 pb-3">
                <h4 className="text-sm font-semibold text-text-primary dark:text-white">
                  Rule Engine & Cache Status
                </h4>
                <StatusBadge
                  status={data.cacheAndRuntime.redisAvailable ? "CONNECTED" : "OFFLINE"}
                  customText={data.cacheAndRuntime.redisAvailable ? "Redis Connected" : "Redis Offline"}
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-lg bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 p-3">
                  <div className="text-xs text-text-secondary dark:text-gray-400">Cache Hit Rate</div>
                  <div className="mt-1 text-lg font-bold text-text-primary dark:text-white">
                    {cacheHitRate}
                  </div>
                  <div className="text-xs text-text-secondary dark:text-gray-400">
                    {cacheHits} hits · {cacheMisses} misses
                  </div>
                </div>

                <div className="rounded-lg bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 p-3">
                  <div className="text-xs text-text-secondary dark:text-gray-400">Sender Auth</div>
                  <div className="mt-1 text-lg font-bold text-text-primary dark:text-white">
                    {senderAllowed}
                  </div>
                  <div className="text-xs text-text-secondary dark:text-gray-400">
                    Allowed · {senderRejected} blocked
                  </div>
                </div>

                <div className="rounded-lg bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 p-3">
                  <div className="text-xs text-text-secondary dark:text-gray-400">Filter Engine</div>
                  <div className="mt-1 text-lg font-bold text-text-primary dark:text-white">
                    {filterMatched}
                  </div>
                  <div className="text-xs text-text-secondary dark:text-gray-400">
                    Matched · {filterRejected} rejected
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-gray-200 dark:border-gray-700">
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-text-primary dark:text-white">
                    Sender Auth Rejections ({data.senderAuthorization.rejectedAuditTotal})
                  </div>
                  {data.senderAuthorization.topRejectionReasons.length === 0 ? (
                    <div className="text-xs text-text-secondary dark:text-gray-400">
                      No rejections in window
                    </div>
                  ) : (
                    <div className="space-y-1">
                      {data.senderAuthorization.topRejectionReasons.slice(0, 5).map((r) => (
                        <div key={r.reasonCode} className="flex justify-between text-xs">
                          <span className="truncate mr-2 text-text-secondary dark:text-gray-300">
                            {r.reasonCode}
                          </span>
                          <span className="font-mono font-semibold text-text-primary dark:text-white">{r.count}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-semibold text-text-primary dark:text-white">
                    Vendor Exclusions ({data.vendorTransformation.exclusionTotal})
                  </div>
                  {data.vendorTransformation.topExcludedVendors.length === 0 ? (
                    <div className="text-xs text-text-secondary dark:text-gray-400">
                      No vendor exclusions
                    </div>
                  ) : (
                    <div className="space-y-1">
                      {data.vendorTransformation.topExcludedVendors.slice(0, 5).map((v) => (
                        <div key={v.vendor} className="flex justify-between text-xs">
                          <span className="truncate mr-2 text-text-secondary dark:text-gray-300">
                            {v.vendor}
                          </span>
                          <span className="font-mono font-semibold text-text-primary dark:text-white">{v.count}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="text-xs text-text-secondary dark:text-gray-400 text-right">
            Last updated {formatDateTime(data.generatedAt)}
          </div>
        </div>
      )}
    </div>
  );
};
