import React, { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Eye, RefreshCw } from "lucide-react";
import { toast } from "react-toastify";
import Button from "../../../components/ui/Button";
import Input from "../../../components/ui/Input";
import Select from "../../../components/ui/Select";
import LoadingSpinner from "../../../components/ui/LoadingSpinner";
import { ChangeRequestDetailModal } from "../../../components/modals/Governance";
import {
  GOVERNED_ENTITY_OPTIONS,
  getGovernanceChangeRequestsApi,
  type GovernanceChangeRequestDto,
} from "../../../api/governanceApi/governanceApi";
import {
  RiskBadge,
  StatusBadge,
  extractApiError,
  formatDateTime,
  getEntityLabel,
} from "../governanceUiHelpers";

interface ApprovalQueueTabProps {
  selectedClientId: number | null;
}

const STATUS_OPTIONS = [
  { value: "PENDING_APPROVAL", label: "Pending Approval" },
  { value: "ACTIVE_OR_APPROVED", label: "Active / Approved" },
  { value: "", label: "All Statuses" },
  { value: "DRAFT", label: "Draft" },
  { value: "SCHEDULED", label: "Scheduled" },
  { value: "REJECTED", label: "Rejected" },
  { value: "CANCELLED", label: "Cancelled" },
];

const RISK_OPTIONS = [
  { value: "", label: "All Risk Levels" },
  { value: "LOW", label: "Low" },
  { value: "HIGH", label: "High" },
];

export const ApprovalQueueTab: React.FC<ApprovalQueueTabProps> = ({
  selectedClientId,
}) => {
  const [items, setItems] = useState<GovernanceChangeRequestDto[]>([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 20;

  // Filters - default to PENDING_APPROVAL so the inbox stays actionable
  const [statusFilter, setStatusFilter] = useState("PENDING_APPROVAL");
  const [riskFilter, setRiskFilter] = useState("");
  const [entityFilter, setEntityFilter] = useState("");
  const [search, setSearch] = useState("");

  // Inspect & Action Modal
  const [inspectItem, setInspectItem] = useState<GovernanceChangeRequestDto | null>(null);

  const fetchQueue = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, any> = { page, page_size: pageSize };
      if (statusFilter) params.status = statusFilter;
      if (riskFilter) params.riskLevel = riskFilter;
      if (entityFilter) params.entityType = entityFilter;
      if (selectedClientId) params.client = selectedClientId;
      if (search.trim()) params.search = search.trim();
      const res = await getGovernanceChangeRequestsApi(params);
      setItems(res.results || []);
      setCount(res.count || 0);
    } catch (err) {
      toast.error(extractApiError(err, "Failed to load change requests"));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, riskFilter, entityFilter, selectedClientId, search]);

  useEffect(() => {
    fetchQueue();
  }, [fetchQueue]);

  const totalPages = Math.max(1, Math.ceil(count / pageSize));

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
              Approval Queue & Change Requests
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Review field-level diffs, enforce 4-eyes approval, or roll back live versions.
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={fetchQueue}>
            <RefreshCw size={14} />
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Input
            placeholder="Search ID, requester, comments..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <Select
            value={statusFilter}
            onChange={(val) => {
              setStatusFilter(val);
              setPage(1);
            }}
            options={STATUS_OPTIONS}
            placeholder="Status"
          />
          <Select
            value={riskFilter}
            onChange={(val) => {
              setRiskFilter(val);
              setPage(1);
            }}
            options={RISK_OPTIONS}
            placeholder="Risk Level"
          />
          <Select
            value={entityFilter}
            onChange={(val) => {
              setEntityFilter(val);
              setPage(1);
            }}
            options={[{ value: "", label: "All Rule Types" }, ...GOVERNED_ENTITY_OPTIONS]}
            placeholder="Rule Type"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
        {loading ? (
          <div className="py-12 flex justify-center">
            <LoadingSpinner />
          </div>
        ) : items.length === 0 ? (
          <div className="py-12 text-center space-y-1">
            <div className="text-sm font-medium text-gray-900 dark:text-white">
              {statusFilter === "PENDING_APPROVAL"
                ? "All clear! No pending change requests."
                : "No change requests match your current filters."}
            </div>
            {statusFilter === "PENDING_APPROVAL" && (
              <div className="text-xs text-gray-500 dark:text-gray-400">
                Switch the status filter to "Active / Approved" or "All Statuses" to view closed tickets.
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700 text-xs">
              <thead className="bg-gray-50 dark:bg-gray-900/50 text-gray-600 dark:text-gray-300 uppercase">
                <tr>
                  <th className="px-3 py-2.5 text-left">Ticket</th>
                  <th className="px-3 py-2.5 text-left">Action</th>
                  <th className="px-3 py-2.5 text-left">Rule Type & Target</th>
                  <th className="px-3 py-2.5 text-left">Client</th>
                  <th className="px-3 py-2.5 text-left">Requester</th>
                  <th className="px-3 py-2.5 text-left">Risk</th>
                  <th className="px-3 py-2.5 text-left">Approvals</th>
                  <th className="px-3 py-2.5 text-left">Status</th>
                  <th className="px-3 py-2.5 text-left">Updated</th>
                  <th className="px-3 py-2.5 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700/60">
                {items.map((req) => (
                  <tr key={req.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/30">
                    <td className="px-3 py-2.5 font-mono font-semibold text-gray-900 dark:text-white">
                      #{req.id}
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-gray-700 dark:text-gray-200">
                      {req.action}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-gray-900 dark:text-white">
                        {req.ruleName || getEntityLabel(req.entityType)}
                      </div>
                      <div className="text-[11px] text-gray-500 flex items-center gap-1.5 font-mono mt-0.5">
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 font-sans font-medium">
                          {req.entityTypeDisplay || getEntityLabel(req.entityType)}
                        </span>
                        <span>ID: #{req.entityId || "NEW"}</span>
                        <span className="text-gray-400">· v{req.baseVersionNo}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-gray-600 dark:text-gray-300">
                      {req.clientScope__name || (req.clientScope ? `#${req.clientScope}` : "Global")}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="text-gray-800 dark:text-gray-200">
                        {req.requester__username || "-"}
                      </div>
                      {req.requester__userType && (
                        <div className="text-[10px] text-gray-500">{req.requester__userType}</div>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <RiskBadge risk={req.riskLevel} />
                    </td>
                    <td className="px-3 py-2.5 font-mono text-gray-700 dark:text-gray-300">
                      {req.approvedCount}/{req.requiredApprovals}
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusBadge status={req.status} />
                    </td>
                    <td className="px-3 py-2.5 text-gray-500 dark:text-gray-400">
                      {formatDateTime(req.updatedAt)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <Button
                        size="xs"
                        variant="secondary"
                        onClick={() => setInspectItem(req)}
                      >
                        <Eye size={13} className="mr-1" /> Inspect
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        <div className="flex items-center justify-between px-4 py-2.5 border-t border-gray-200 dark:border-gray-700 text-xs text-gray-600 dark:text-gray-400">
          <span>
            Showing page {page} of {totalPages} ({count} total)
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

      {/* Inspect / Action Modal */}
      <ChangeRequestDetailModal
        isOpen={Boolean(inspectItem)}
        onClose={() => setInspectItem(null)}
        changeRequest={inspectItem}
        onUpdated={(updated) => {
          setInspectItem(updated);
          fetchQueue();
        }}
      />
    </div>
  );
};
