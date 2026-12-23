import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, AlertTriangle, Clock, Gauge, Home, Hourglass, Layers, RefreshCw, Search } from "lucide-react";
import { NavLink } from "react-router-dom";
import { toast } from "react-toastify";
import {
  getQueueHealthApi,
  getQueueHealthVendorApi,
  type QueueHealthResponse,
  type QueueHealthVendor,
  type QueueHealthVendorDetail,
} from "../../api/reportApi/r4MonitoringApi";
import Button from "../../components/ui/Button";
import Input from "../../components/ui/Input";
import Modal from "../../components/ui/Modal";
import Select from "../../components/ui/Select";
import StatCard from "../../components/ui/StatCard";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { formatDateTime } from "../../helper/dateFormatter";

// Queue Health (Module A, 2026-12-23). Read-only monitoring of never-sent
// messages waiting for their first vendor submission. Nothing on this page
// changes a message, route, billing record or vendor connection.

const REFRESH_MS = 30_000;

const HEALTH_OPTIONS = [
  { value: "ALL", label: "All" },
  { value: "CRITICAL", label: "Critical" },
  { value: "WARNING", label: "Warning" },
  { value: "HEALTHY", label: "Healthy" },
];

const ALERT_LABELS: Record<string, string> = {
  queue_oldest_wait: "Oldest message waiting",
  queue_expiry_risk: "Messages approaching expiry",
  queue_expiry_overdue: "Past deadline, not expired",
  queue_backlog_drain: "Long drain estimate",
  vendor_capacity_saturated: "Vendor capacity saturated",
  vendor_offline_with_queue: "Vendor offline with queue",
  queue_dispatch_delay: "Dispatch delay",
  redis_memory_high: "Redis memory high",
};

const formatDuration = (seconds: number | null | undefined): string => {
  if (seconds === null || seconds === undefined) return "Unavailable";
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
};

const fmtNumber = (n: number | null | undefined) => (n === null || n === undefined ? "N/A" : n.toLocaleString());
const fmtPct = (n: number | null | undefined) => (n === null || n === undefined ? "N/A" : `${n}%`);

const BarList: React.FC<{ rows: { bucket: string; parts: number }[]; highlight?: (bucket: string) => boolean }> = ({
  rows,
  highlight,
}) => {
  const max = Math.max(1, ...rows.map((r) => r.parts));
  return (
    <div className="space-y-1.5">
      {rows.map((r) => (
        <div key={r.bucket} className="flex items-center gap-2 text-xs">
          <span className="w-20 shrink-0 text-text-secondary dark:text-gray-400">{r.bucket}</span>
          <div className="flex-1 h-3 bg-gray-100 dark:bg-gray-700 rounded">
            <div
              className={`h-3 rounded ${highlight && highlight(r.bucket) && r.parts ? "bg-rose-500" : "bg-primary"}`}
              style={{ width: `${(r.parts / max) * 100}%` }}
            />
          </div>
          <span className="w-16 shrink-0 text-right font-medium text-text-primary dark:text-white">
            {r.parts.toLocaleString()}
          </span>
        </div>
      ))}
    </div>
  );
};

const TrendLine: React.FC<{ history: QueueHealthVendorDetail["history"] }> = ({ history }) => {
  if (history.length < 2) {
    return <p className="text-xs text-text-secondary">Not enough samples yet (one per minute).</p>;
  }
  const width = 560;
  const height = 90;
  const max = Math.max(1, ...history.map((h) => h.queued));
  const t0 = history[0].t;
  const span = Math.max(1, history[history.length - 1].t - t0);
  const points = history
    .map((h) => `${((h.t - t0) / span) * width},${height - (h.queued / max) * (height - 6) - 3}`)
    .join(" ");
  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-24" role="img" aria-label="Queued parts over time">
        <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2" className="text-primary" />
      </svg>
      <div className="flex justify-between text-[11px] text-text-secondary">
        <span>{new Date(t0 * 1000).toLocaleTimeString()}</span>
        <span>max {max.toLocaleString()} queued</span>
        <span>{new Date(history[history.length - 1].t * 1000).toLocaleTimeString()}</span>
      </div>
    </div>
  );
};

const VendorDetailModal: React.FC<{ vendor: QueueHealthVendor | null; onClose: () => void }> = ({
  vendor,
  onClose,
}) => {
  const [detail, setDetail] = useState<QueueHealthVendorDetail | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!vendor) {
      setDetail(null);
      return;
    }
    setLoading(true);
    getQueueHealthVendorApi(vendor.vendor_id)
      .then(setDetail)
      .catch(() => toast.error("Failed to load vendor queue details."))
      .finally(() => setLoading(false));
  }, [vendor]);

  return (
    <Modal
      isOpen={!!vendor}
      onClose={onClose}
      title={vendor ? `Queue Health: ${vendor.name}` : ""}
      className="max-w-4xl"
      isLoading={loading}
      loadingText="Loading queue details..."
    >
      {vendor && (
        <div className="space-y-5 text-sm">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <div className="text-xs text-text-secondary">Health</div>
              <StatusBadge status={vendor.health} />
            </div>
            <div>
              <div className="text-xs text-text-secondary">Connection</div>
              <StatusBadge status={vendor.bind_status} />
            </div>
            <div>
              <div className="text-xs text-text-secondary">TPS configured / actual / available</div>
              <div className="font-medium">
                {vendor.configured_tps || "unlimited"} / {vendor.actual_tps} / {vendor.available_tps ?? "N/A"}
              </div>
            </div>
            <div>
              <div className="text-xs text-text-secondary">Drain estimate</div>
              <div className="font-medium">{formatDuration(vendor.drain_seconds)}</div>
              <div className="text-[11px] text-text-secondary">{vendor.drain_basis}; estimate, assumes no new arrivals</div>
            </div>
          </div>

          {detail && (
            <>
              <div className="grid md:grid-cols-2 gap-5">
                <div>
                  <h3 className="font-semibold mb-2">Waiting time (since acceptance)</h3>
                  <BarList rows={detail.age_distribution} />
                </div>
                <div>
                  <h3 className="font-semibold mb-2">Time left before queue deadline</h3>
                  <BarList rows={detail.time_to_deadline} highlight={(b) => b === "overdue" || b === "< 10 min"} />
                </div>
              </div>

              <div>
                <h3 className="font-semibold mb-2">Queued parts, last 3 hours</h3>
                <TrendLine history={detail.history} />
              </div>

              <div>
                <h3 className="font-semibold mb-2">Customer contribution (top 20)</h3>
                {detail.clients.length === 0 ? (
                  <p className="text-xs text-text-secondary">No queued parts.</p>
                ) : (
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-left text-text-secondary border-b border-gray-200 dark:border-gray-700">
                        <th className="py-1">Client</th>
                        <th className="py-1 text-right">Queued parts</th>
                        <th className="py-1 text-right">Share</th>
                        <th className="py-1 text-right">Oldest wait</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detail.clients.map((c) => (
                        <tr key={c.client_id} className="border-b border-gray-100 dark:border-gray-700">
                          <td className="py-1">{c.client}</td>
                          <td className="py-1 text-right">{c.queued.toLocaleString()}</td>
                          <td className="py-1 text-right">
                            {vendor.queued ? `${((c.queued * 100) / vendor.queued).toFixed(1)}%` : "-"}
                          </td>
                          <td className="py-1 text-right">{formatDuration(c.oldest_wait_seconds)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              <div>
                <h3 className="font-semibold mb-2">Alert history</h3>
                {detail.alerts.length === 0 ? (
                  <p className="text-xs text-text-secondary">No queue alerts for this vendor.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {detail.alerts.map((a) => (
                      <li key={a.id} className="flex items-start gap-2 text-xs">
                        <StatusBadge status={a.severity} />
                        <StatusBadge status={a.status} />
                        <span className="flex-1">
                          <span className="font-medium">{ALERT_LABELS[a.event_type] || a.event_type}</span>
                          {" - "}
                          {a.message}
                          <span className="block text-text-secondary">
                            {formatDateTime(a.first_detected_at)}
                            {a.resolved_at ? ` → resolved ${formatDateTime(a.resolved_at)}` : ""} · seen{" "}
                            {a.occurrence_count}×
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </Modal>
  );
};

const QueueHealth: React.FC = () => {
  const [data, setData] = useState<QueueHealthResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [healthFilter, setHealthFilter] = useState("ALL");
  const [selected, setSelected] = useState<QueueHealthVendor | null>(null);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      setData(await getQueueHealthApi());
    } catch {
      toast.error("Failed to load queue health.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const timer = setInterval(fetchData, REFRESH_MS);
    return () => clearInterval(timer);
  }, [fetchData]);

  const summary = data?.summary;
  const vendors = useMemo(() => {
    const list = summary?.vendors ?? [];
    const term = search.trim().toLowerCase();
    return list.filter(
      (v) =>
        (healthFilter === "ALL" || v.health === healthFilter) &&
        (!term || v.name.toLowerCase().includes(term) || String(v.vendor_id).includes(term)),
    );
  }, [summary, search, healthFilter]);

  const platform = summary?.platform;
  const resources = summary?.resources;

  return (
    <div className="container mx-auto pb-6">
      <div className="mb-4 flex flex-row items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold text-text-primary dark:text-white mr-2">Queue Health</h1>
          <p className="text-xs text-text-secondary dark:text-gray-400 mt-0.5">
            Messages waiting for their first vendor submission, their expiry risk and vendor capacity. Queue validity{" "}
            {summary ? `${summary.validity_hours} h` : "-"}. Updated every minute; monitoring only.
          </p>
        </div>
        <div className="flex items-center space-x-2 text-sm text-text-secondary shrink-0 pt-1">
          <Home size={16} className="text-gray-400" />
          <NavLink to="/dashboard" className="text-gray-400 hover:text-primary">
            Home
          </NavLink>
          <span>/</span>
          <span className="text-text-primary dark:text-white font-medium">Queue Health</span>
        </div>
      </div>

      {data && data.stale && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-900/20 px-3 py-2 text-sm text-amber-800 dark:text-amber-300">
          <AlertTriangle size={16} />
          {data.summary
            ? `Figures are ${formatDuration(data.age_seconds)} old: the queue monitor has not reported recently.`
            : data.error || "No queue figures yet: the queue monitor has not reported."}
          {data.collector?.status === "failed" && ` Last error: ${data.collector.error}`}
        </div>
      )}

      {platform && (
        <>
          <div className="mb-2 flex items-center gap-3 text-sm">
            <span className="text-text-secondary">Platform:</span>
            <StatusBadge status={platform.health} />
            <span className="text-text-secondary">
              {platform.vendors_by_health.CRITICAL} critical · {platform.vendors_by_health.WARNING} warning ·{" "}
              {platform.vendors_by_health.HEALTHY} healthy · {platform.open_alerts} open alert(s)
            </span>
            <span className="ml-auto text-xs text-text-secondary">
              {summary && `as of ${formatDateTime(summary.generated_at)} (${summary.query_ms} ms)`}
            </span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 mb-4">
            <StatCard title="Waiting for first send" value={fmtNumber(platform.queued)} icon={<Layers size={18} />} />
            <StatCard title="In dispatch" value={fmtNumber(platform.in_dispatch)} icon={<Activity size={18} />} />
            <StatCard title="Oldest waiting" value={formatDuration(platform.oldest_wait_seconds)} icon={<Clock size={18} />} />
            <StatCard
              title="Expiring within 60 min"
              value={fmtNumber(platform.expiring_60m)}
              trendText={`${fmtNumber(platform.expiring_30m)} < 30m · ${fmtNumber(platform.expiring_10m)} < 10m`}
              icon={<Hourglass size={18} />}
            />
            <StatCard
              title="Past deadline, not expired"
              value={fmtNumber(platform.overdue)}
              valueClassName={platform.overdue_stuck ? "text-rose-600" : ""}
              icon={<AlertTriangle size={18} />}
            />
            <StatCard title="Accepted by vendors (TPS)" value={platform.actual_tps} icon={<Gauge size={18} />} />
          </div>
        </>
      )}

      {resources && (
        <div className="mb-4 grid md:grid-cols-3 gap-3 text-xs">
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-3">
            <div className="font-semibold mb-1">Redis</div>
            {resources.redis ? (
              <div className="text-text-secondary space-y-0.5">
                <div>
                  Memory {fmtPct(resources.redis.memory_pct)} of {resources.redis.limit_basis ?? "N/A"} (
                  {Math.round(resources.redis.used_bytes / 1048576).toLocaleString()} MB)
                </div>
                <div>Evicted keys {fmtNumber(resources.redis.evicted_keys)} · ping {resources.redis.ping_ms} ms</div>
              </div>
            ) : (
              <div className="text-text-secondary">Unavailable</div>
            )}
          </div>
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-3">
            <div className="font-semibold mb-1">Server, database & workers</div>
            {resources.server ? (
              <div className="text-text-secondary space-y-0.5">
                <div>
                  CPU {fmtPct(resources.server.cpu_pct)} · RAM {fmtPct(resources.server.ram_pct)} · disk{" "}
                  {fmtPct(resources.server.disk_pct)}
                </div>
                <div>
                  DB connections {fmtNumber(resources.server.db_connections)} / {fmtNumber(resources.server.db_max_connections)} ·
                  size {resources.server.db_size ?? "N/A"}
                </div>
                <div>
                  Celery nodes {fmtNumber(resources.server.celery_nodes)} · pending tasks{" "}
                  {fmtNumber(resources.server.celery_pending_tasks)}
                </div>
              </div>
            ) : (
              <div className="text-text-secondary">Unavailable</div>
            )}
          </div>
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-3">
            <div className="font-semibold mb-1">SMPP gateway</div>
            {resources.gateway ? (
              <div className="text-text-secondary space-y-0.5">
                <div className="flex items-center gap-1">
                  Status <StatusBadge status={resources.gateway.status} />
                </div>
                <div>
                  File handles {fmtPct(resources.gateway.fd_used_pct)} · infra gate {resources.gateway.infra_gate_state ?? "N/A"}
                </div>
                <div>Outbound queue {fmtNumber(platform?.gateway_queue)} parts</div>
              </div>
            ) : (
              <div className="text-text-secondary">Unavailable</div>
            )}
          </div>
        </div>
      )}

      <div className="mb-3 flex flex-wrap items-end gap-3">
        <div className="w-64">
          <Input
            label="Vendor"
            placeholder="Name or ID"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search size={14} />}
          />
        </div>
        <div className="w-48">
          <Select
            label="Health"
            value={healthFilter}
            onChange={(v) => setHealthFilter(v || "ALL")}
            options={HEALTH_OPTIONS}
            clearable={false}
          />
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={fetchData}
          leftIcon={<RefreshCw size={14} className={isLoading ? "animate-spin" : ""} />}
        >
          Refresh
        </Button>
      </div>

      <div className="overflow-x-auto bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-text-secondary border-b border-gray-200 dark:border-gray-700">
              <th className="px-3 py-2">Vendor</th>
              <th className="px-3 py-2">Connected</th>
              <th className="px-3 py-2 text-right">Queue</th>
              <th className="px-3 py-2 text-right">In dispatch</th>
              <th className="px-3 py-2 text-right">Oldest wait</th>
              <th className="px-3 py-2 text-right">TPS config / actual</th>
              <th className="px-3 py-2 text-right">Use (15m)</th>
              <th className="px-3 py-2 text-right">Drain estimate</th>
              <th className="px-3 py-2 text-right">Expiring 60m</th>
              <th className="px-3 py-2">Health</th>
            </tr>
          </thead>
          <tbody>
            {vendors.length === 0 && (
              <tr>
                <td colSpan={10} className="px-3 py-6 text-center text-text-secondary">
                  {summary ? "No vendor has messages waiting." : isLoading ? "Loading..." : "No data."}
                </td>
              </tr>
            )}
            {vendors.map((v) => (
              <tr
                key={v.vendor_id}
                onClick={() => setSelected(v)}
                className="border-b border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer"
              >
                <td className="px-3 py-2 font-medium text-primary">
                  {v.name} <span className="text-xs text-text-secondary">#{v.vendor_id}</span>
                </td>
                <td className="px-3 py-2">
                  <StatusBadge status={v.bind_status} />
                  {v.offline_seconds ? (
                    <span className="ml-1 text-xs text-text-secondary">{formatDuration(v.offline_seconds)}</span>
                  ) : null}
                </td>
                <td className="px-3 py-2 text-right">
                  {v.queued.toLocaleString()}
                  {v.growing && <span className="ml-1 text-xs text-rose-600" title="Larger than 15 minutes ago">▲</span>}
                </td>
                <td className="px-3 py-2 text-right">{v.in_dispatch.toLocaleString()}</td>
                <td className="px-3 py-2 text-right">{formatDuration(v.oldest_wait_seconds)}</td>
                <td className="px-3 py-2 text-right">
                  {v.configured_tps || "∞"} / {v.actual_tps}
                </td>
                <td className="px-3 py-2 text-right">{fmtPct(v.utilisation_15m_pct)}</td>
                <td className="px-3 py-2 text-right" title={v.drain_basis}>
                  {v.queued ? formatDuration(v.drain_seconds) : "-"}
                </td>
                <td className="px-3 py-2 text-right">
                  {v.expiring_60m.toLocaleString()}
                  {v.queued ? <span className="text-xs text-text-secondary"> ({v.expiring_60m_pct}%)</span> : null}
                </td>
                <td className="px-3 py-2">
                  <StatusBadge status={v.health} />
                  {v.alerts.length > 0 && (
                    <span className="ml-1 text-xs text-text-secondary">
                      {v.alerts.map((a) => ALERT_LABELS[a.event_type] || a.event_type).join(", ")}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-text-secondary">
        Drain estimates use each vendor's throughput accepted over the last 5 minutes and assume no new arrivals; they are
        estimates, not guaranteed clearance times. Alerts appear in Operational Alerts, where they can be acknowledged and
        assigned.
      </p>

      <VendorDetailModal vendor={selected} onClose={() => setSelected(null)} />
    </div>
  );
};

export default QueueHealth;
