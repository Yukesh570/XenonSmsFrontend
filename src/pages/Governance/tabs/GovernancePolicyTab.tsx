import React, { useCallback, useEffect, useState } from "react";
import { Save, Settings2 } from "lucide-react";
import { toast } from "react-toastify";
import Button from "../../../components/ui/Button";
import Input from "../../../components/ui/Input";
import Select from "../../../components/ui/Select";
import ToggleSwitch from "../../../components/ui/ToggleSwitch";
import LoadingSpinner from "../../../components/ui/LoadingSpinner";
import {
  createGovernancePolicyApi,
  getGovernancePoliciesApi,
  updateGovernancePolicyApi,
  type GovernancePolicyDto,
} from "../../../api/governanceApi/governanceApi";
import { notifyApiError } from "../governanceUiHelpers";
import { usePagePermissions } from "../../../hooks/usePagePermissions";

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
  const { canCreate, canUpdate } = usePagePermissions();
  const [policy, setPolicy] = useState<GovernancePolicyDto | null>(null);
  const canSavePolicy = policy?.id ? canUpdate : (canCreate || canUpdate);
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
      notifyApiError(err, "Failed to load governance policy");
    } finally {
      setLoading(false);
    }
  }, [selectedClientId]);

  useEffect(() => {
    loadPolicy();
  }, [loadPolicy]);

  const handleSave = async () => {
    if (!canSavePolicy) {
      toast.error("Action locked: No permission to save governance policy.");
      return;
    }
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
      notifyApiError(err, "Failed to save governance policy");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 dark:border-gray-700 pb-3">
        <div>
          <h3 className="text-sm font-semibold text-text-primary dark:text-white flex items-center gap-2">
            <Settings2 size={16} className="text-primary" />
            {selectedClientId
              ? `Client Governance Policy (Client #${selectedClientId})`
              : "Global Governance Policy"}
          </h3>
          <p className="text-xs text-text-secondary dark:text-gray-400 mt-0.5">
            Configure approval enforcement mode, separation of duties, import limits, and audit retention.
          </p>
        </div>
        {canSavePolicy && (
          <Button size="sm" variant="primary" disabled={saving || loading} onClick={handleSave} leftIcon={<Save size={14} />}>
            {saving ? "Saving..." : "Save Policy"}
          </Button>
        )}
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
                disabled={!canSavePolicy}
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
                disabled={!canSavePolicy}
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
                disabled={!canSavePolicy}
                onChange={(e) => setBulkMaxRows(e.target.value)}
              />
              <Input
                label="Max Bulk CSV File Size (MB)"
                type="number"
                min={1}
                value={bulkMaxFileSizeMb}
                disabled={!canSavePolicy}
                onChange={(e) => setBulkMaxFileSizeMb(e.target.value)}
              />
            </div>

            <div className="divide-y divide-gray-200 dark:divide-gray-700 mt-4 pt-2 border-t border-gray-200 dark:border-gray-700">
              <div className="flex items-center justify-between py-3">
                <div className="space-y-0.5 pr-4">
                  <span className="text-sm font-medium text-text-primary dark:text-white">
                    Enforce Separation of Duties
                  </span>
                  <p className="text-xs text-text-secondary dark:text-gray-400">
                    Requester cannot approve their own change request.
                  </p>
                </div>
                <ToggleSwitch
                  checked={separationOfDuties}
                  disabled={!canSavePolicy}
                  onChange={setSeparationOfDuties}
                />
              </div>

              <div className="flex items-center justify-between py-3 pb-1">
                <div className="space-y-0.5 pr-4">
                  <span className="text-sm font-medium text-text-primary dark:text-white">
                    Allow Partial Bulk Import
                  </span>
                  <p className="text-xs text-text-secondary dark:text-gray-400">
                    Apply valid rows instead of rejecting the entire batch on errors.
                  </p>
                </div>
                <ToggleSwitch
                  checked={bulkAllowPartialDefault}
                  disabled={!canSavePolicy}
                  onChange={setBulkAllowPartialDefault}
                />
              </div>
            </div>
          </fieldset>
        </div>
      )}
    </div>
  );
};
