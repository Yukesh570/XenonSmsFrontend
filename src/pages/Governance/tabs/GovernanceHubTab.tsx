import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  BarChart3,
  ClipboardCheck,
  History,
  Settings2,
  ShieldCheck,
} from "lucide-react";
import Select from "../../../components/ui/Select";
import { ApprovalQueueTab } from "./ApprovalQueueTab";
import { RuleHistoryTab } from "./RuleHistoryTab";
import { GovernanceAnalyticsTab } from "./GovernanceAnalyticsTab";
import { AuditLogTab } from "./AuditLogTab";
import { GovernancePolicyTab } from "./GovernancePolicyTab";

export type GovernanceSubTab =
  | "queue"
  | "history"
  | "analytics"
  | "audit"
  | "policy";

interface GovernanceHubTabProps {
  selectedClientId: number | null;
  setSelectedClientId: (id: number | null) => void;
  clients: any[];
}

const SUB_TABS: { id: GovernanceSubTab; label: string; icon: React.ReactNode }[] = [
  { id: "queue", label: "Approval Queue", icon: <ClipboardCheck size={15} /> },
  { id: "history", label: "Rule History & Diff", icon: <History size={15} /> },
  { id: "analytics", label: "Analytics", icon: <BarChart3 size={15} /> },
  { id: "audit", label: "Audit Log", icon: <ShieldCheck size={15} /> },
  { id: "policy", label: "Governance Policy", icon: <Settings2 size={15} /> },
];

export const GovernanceHubTab: React.FC<GovernanceHubTabProps> = ({
  selectedClientId,
  setSelectedClientId,
  clients,
}) => {
  const location = useLocation();
  const navigate = useNavigate();

  const readSubTabFromUrl = (): GovernanceSubTab => {
    const params = new URLSearchParams(location.search);
    const val = params.get("subtab") as GovernanceSubTab;
    if (val && SUB_TABS.some((t) => t.id === val)) {
      return val;
    }
    return "queue";
  };

  const [subTab, setSubTab] = useState<GovernanceSubTab>(readSubTabFromUrl);

  useEffect(() => {
    setSubTab(readSubTabFromUrl());
  }, [location.search]);

  const handleSubTabChange = (next: GovernanceSubTab) => {
    setSubTab(next);
    const params = new URLSearchParams(location.search);
    if (!location.pathname.toLowerCase().includes("governance")) {
      params.set("tab", "governance");
    }
    params.set("subtab", next);
    navigate({ pathname: location.pathname, search: params.toString() }, { replace: true });
  };

  const clientOptions = [
    { value: "", label: "All Clients / Global" },
    ...clients.map((c) => ({ value: String(c.id), label: c.name || `Client #${c.id}` })),
  ];

  return (
    <div className="space-y-4">
      {/* Sub-navigation & Client Scope Bar */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {SUB_TABS.map((t) => {
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => handleSubTabChange(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  active
                    ? "bg-primary text-white shadow-sm"
                    : "text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="w-full lg:w-64">
          <Select
            value={selectedClientId ? String(selectedClientId) : ""}
            onChange={(val) => setSelectedClientId(val ? Number(val) : null)}
            options={clientOptions}
            placeholder="Filter by Client Scope"
            clearable
          />
        </div>
      </div>

      {/* Active Sub-Tab Panel */}
      {subTab === "queue" && <ApprovalQueueTab selectedClientId={selectedClientId} />}
      {subTab === "history" && <RuleHistoryTab selectedClientId={selectedClientId} />}
      {subTab === "analytics" && (
        <GovernanceAnalyticsTab selectedClientId={selectedClientId} />
      )}
      {subTab === "audit" && <AuditLogTab selectedClientId={selectedClientId} />}
      {subTab === "policy" && <GovernancePolicyTab selectedClientId={selectedClientId} />}
    </div>
  );
};
