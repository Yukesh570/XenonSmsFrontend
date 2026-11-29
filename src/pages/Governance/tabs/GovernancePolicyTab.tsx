import React, { useCallback, useEffect, useState } from "react";
import { Save, Settings2 } from "lucide-react";
import { toast } from "react-toastify";
import Button from "../../../components/ui/Button";
import Input from "../../../components/ui/Input";
import Select from "../../../components/ui/Select";
import LoadingSpinner from "../../../components/ui/LoadingSpinner";
import {
  createGovernancePolicyApi,
  getGovernancePoliciesApi,
  updateGovernancePolicyApi,
  type GovernancePolicyDto,
} from "../../../api/governanceApi/governanceApi";
import { extractApiError } from "../governanceUiHelpers";

interface GovernancePolicyTabProps {
  selectedClientId: number | null;
}

const MODE_OPTIONS = [
  { value: "DISABLED", label: "Disabled (Direct Live Edits Allowed)" },
  { value: "ADVISORY", label: "Advisory (Log Warnings, Allow Live Edits)" },
  { value: "ENFORCED", label: "Enforced (Require Approval Workflow)" },
];

export const GovernancePolicyTab: React.FC<GovernancePolicyTabProps> = ({
  selectedClientId,
}) => {
  const [policy, setPolicy] = useState<GovernancePolicyDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [enforcementMode, setEnforcementMode] = useState<"DISABLED" | "ADVISORY" | "ENFORCED">(
    "DISABLED"
  );
  const [separationOfDuties, setSeparationOfDuties] = useState(true);
  const [bulkMaxRows, setBulkMaxRows] = useState("5000");
  const [bulkMaxFileSizeMb, setBulkMaxFileSizeMb] = useState("5");
  const [bulkAllowPartialDefault, setBulkAllowPartialDefault] = useState(false);
  const [auditRetentionDays, setAuditRetentionDays] = useState("365");

  const loadPolicy = useCallback(async () => {
    setLoading(true);
    try {
      const list = await getGovernancePoliciesApi(selectedClientId ?? "global");
      const matched =
        list.find((p) => (p.clientScope ?? null) === (selectedClientId ?? null)) || null;
      setPolicy(matched);
      if (matched) {
        setEnforcementMode(matched.enforcementMode);
        setSeparationOfDuties(Boolean(matched.separationOfDuties));
        setBulkMaxRows(String(matched.bulkMaxRows));
        setBulkMaxFileSizeMb(String(matched.bulkMaxFileSizeMb));
        setBulkAllowPartialDefault(Boolean(matched.bulkAllowPartialDefault));
        setAuditRetentionDays(String(matched.auditRetentionDays));
      } else {
        setEnforcementMode("DISABLED");
        setSeparationOfDuties(true);
        setBulkMaxRows("5000");
        setBulkMaxFileSizeMb("5");
        setBulkAllowPartialDefault(false);
        setAuditRetentionDays("365");
      }
    } catch (err) {
      toast.error(extractApiError(err, "Failed to load governance policy"));
    } finally {
      setLoading(false);
    }
  }, [selectedClientId]);

  useEffect(() => {
    loadPolicy();
  }, [loadPolicy]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload: Partial<GovernancePolicyDto> = {
        clientScope: selectedClientId ?? null,
        enforcementMode,
        separationOfDuties,
        bulkMaxRows: Math.max(1, Number(bulkMaxRows) || 5000),
        bulkMaxFileSizeMb: Math.max(1, Number(bulkMaxFileSizeMb) || 5),
        bulkAllowPartialDefault,
        auditRetentionDays: Math.max(30, Number(auditRetentionDays) || 365),
      };
      if (policy?.id) {
        await updateGovernancePolicyApi(policy.id, payload);
      } else {
        await createGovernancePolicyApi(payload);
      }
      toast.success("Governance policy saved");
      loadPolicy();
    } catch (err) {
      toast.error(extractApiError(err, "Failed to save governance policy"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 dark:border-gray-700 pb-3">
        <div>
          <h3 className="text-sm font-semibold text-gray-900 dark:text-white flex items-center gap-2">
            <Settings2 size={16} className="text-primary" />
            {selectedClientId
              ? `Client Governance Policy (Client #${selectedClientId})`
              : "Global Default Governance Policy"}
          </h3>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Configure approval enforcement mode, 4-eyes separation of duties, CSV guardrails, and audit retention.
          </p>
        </div>
        <Button size="sm" variant="primary" disabled={saving || loading} onClick={handleSave}>
          <Save size={14} className="mr-1" /> {saving ? "Saving..." : "Save Policy"}
        </Button>
      </div>

      {loading ? (
        <div className="py-10 flex justify-center">
          <LoadingSpinner />
        </div>
      ) : (
        <div className="space-y-5">
          <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
            <legend className="text-sm font-semibold text-primary px-2">
              Workflow & Audit Settings
            </legend>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Select
                label="Enforcement Mode"
                value={enforcementMode}
                onChange={(val) =>
                  setEnforcementMode(val as "DISABLED" | "ADVISORY" | "ENFORCED")
                }
                options={MODE_OPTIONS}
              />
              <Input
                label="Audit Retention (Days)"
                type="number"
                min={30}
                value={auditRetentionDays}
                onChange={(e) => setAuditRetentionDays(e.target.value)}
              />
            </div>
          </fieldset>

          <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
            <legend className="text-sm font-semibold text-primary px-2">
              Bulk CSV Guardrails & Controls
            </legend>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                label="Max Bulk CSV Rows per Upload"
                type="number"
                min={1}
                value={bulkMaxRows}
                onChange={(e) => setBulkMaxRows(e.target.value)}
              />
              <Input
                label="Max Bulk CSV File Size (MB)"
                type="number"
                min={1}
                value={bulkMaxFileSizeMb}
                onChange={(e) => setBulkMaxFileSizeMb(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap gap-6 pt-4 text-xs">
              <label className="inline-flex items-center gap-2 text-gray-700 dark:text-gray-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={separationOfDuties}
                  onChange={(e) => setSeparationOfDuties(e.target.checked)}
                  className="rounded border-gray-300 text-primary focus:ring-primary"
                />
                Enforce 4-Eyes Separation of Duties (requester cannot approve own change)
              </label>

              <label className="inline-flex items-center gap-2 text-gray-700 dark:text-gray-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bulkAllowPartialDefault}
                  onChange={(e) => setBulkAllowPartialDefault(e.target.checked)}
                  className="rounded border-gray-300 text-primary focus:ring-primary"
                />
                Allow Partial Bulk Import by Default (otherwise All-or-Nothing)
              </label>
            </div>
          </fieldset>
        </div>
      )}
    </div>
  );
};
