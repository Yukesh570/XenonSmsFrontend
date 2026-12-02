import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  BarChart3,
  ClipboardCheck,
  History,
  RotateCcw,
  Settings2,
  ShieldCheck,
} from "lucide-react";
import Button from "../../../components/ui/Button";
import Select from "../../../components/ui/Select";
import Tabs from "../../../components/ui/Tabs";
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
  { id: "queue", label: "Approval Queue", icon: <ClipboardCheck size={16} /> },
  { id: "history", label: "Rule History & Diff", icon: <History size={16} /> },
  { id: "analytics", label: "Analytics", icon: <BarChart3 size={16} /> },
  { id: "audit", label: "Audit Log", icon: <ShieldCheck size={16} /> },
  { id: "policy", label: "Governance Policy", icon: <Settings2 size={16} /> },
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
    ...clients.map((c) => ({
      value: String(c.id),
      label: c.name
        ? c.companyName
          ? `${c.name} (${c.companyName})`
          : c.name
        : c.companyName || `Client #${c.id}`,
    })),
  ];

  return (
    <div className="space-y-4">
      <Tabs
        tabs={SUB_TABS}
        activeTab={subTab}
        onChange={handleSubTabChange}
      />

      {/* Sleek, Compact Client Scope Box */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm p-4 sm:p-5">
        <div className="flex flex-col md:flex-row items-end gap-4">
          <div className="flex-1 w-full max-w-md">
            <Select
              label="Client"
              placeholder="All Clients / Global"
              value={selectedClientId ? String(selectedClientId) : ""}
              onChange={(val) => setSelectedClientId(val ? Number(val) : null)}
              options={clientOptions}
              clearable
            />
          </div>
          <div>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setSelectedClientId(null)}
              leftIcon={<RotateCcw size={15} />}
            >
              Clear
            </Button>
          </div>
        </div>
      </div>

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
