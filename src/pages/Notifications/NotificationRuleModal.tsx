import React, { useState, useEffect } from "react";
import { toast } from "react-toastify";
import { Plus, Trash } from "lucide-react";

import Modal from "../../components/ui/Modal";
import Button from "../../components/ui/Button";
import Input from "../../components/ui/Input";
import Select from "../../components/ui/Select";
import ToggleSwitch from "../../components/ui/ToggleSwitch";

import {
  createNotificationRuleApi,
  updateNotificationRuleApi,
  type NotificationRuleData,
  type NotificationRuleRecipientData,
} from "../../api/notificationRuleApi/notificationRuleApi";
import {
  getNotificationEventTypesApi,
  type NotificationEventTypeData,
} from "../../api/notificationEventTypeApi/notificationEventTypeApi";
import { getCompaniesApi } from "../../api/companyApi/companyApi";
import { getClientsApi } from "../../api/clientApi/clientApi";
import { getVendorsApi } from "../../api/connectivityApi/vendorApi";

import {
  type Option,
  SCOPE_OPTIONS,
  OPERATOR_OPTIONS,
  SEVERITY_OPTIONS,
  RECIPIENT_TYPE_OPTIONS,
  ROLE_CODE_OPTIONS,
  CONTACT_TYPE_OPTIONS,
  CHANNEL_OPTIONS,
  extractApiError,
} from "./notificationConstants";

interface NotificationRuleModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  moduleName: string;
  editingData: NotificationRuleData | null;
  isViewMode?: boolean;
}

// Recipient row shape used inside the form (all values kept as strings for inputs)
interface RecipientRow {
  id: number | null;
  recipientType: string;
  roleCode: string;
  user: string;
  contactType: string;
  channel: string;
  minimumSeverity: string;
  notifyOnOpen: boolean;
  notifyOnRepeat: boolean;
  notifyOnResolve: boolean;
  isEnabled: boolean;
}

const emptyRecipient = (): RecipientRow => ({
  id: null,
  recipientType: "ROLE",
  roleCode: "NOC",
  user: "",
  contactType: "",
  channel: "EMAIL",
  minimumSeverity: "",
  notifyOnOpen: true,
  notifyOnRepeat: false,
  notifyOnResolve: false,
  isEnabled: true,
});

const DISCRETE_ALERT_CODES = new Set([
  "VENDOR_BIND_STATUS",
  "CLIENT_BIND_STATUS",
  "COMPANY_CREDIT_EXHAUSTED",
  "POSTGRES_DOWN",
  "REDIS_DOWN",
  "RABBITMQ_DOWN",
]);

const WINDOWED_ALERT_CODES = new Set([
  "DELIVERY_RATE_LOW",
  "SMS_FAILED_COUNT_HIGH",
  "SMS_UNDELIVERED_COUNT_HIGH",
  "SMS_REJECTED_COUNT_HIGH",
]);

const NotificationRuleModal: React.FC<NotificationRuleModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  moduleName,
  editingData,
  isViewMode = false,
}) => {
  const [formData, setFormData] = useState({
    eventType: "",
    scopeType: "GLOBAL",
    company: "",
    client: "",
    vendor: "",
    operator: "",
    thresholdValue: "",
    windowMinutes: "",
    severity: "WARNING",
    cooldownSeconds: "0",
    repeatIntervalSeconds: "0",
    isEnabled: true,
  });

  const [recipients, setRecipients] = useState<RecipientRow[]>([]);
  const [eventTypeOptions, setEventTypeOptions] = useState<Option[]>([]);
  const [eventTypeMap, setEventTypeMap] = useState<Record<string, NotificationEventTypeData>>({});
  const [companyOptions, setCompanyOptions] = useState<Option[]>([]);
  const [clientOptions, setClientOptions] = useState<Option[]>([]);
  const [vendorOptions, setVendorOptions] = useState<Option[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string>("");

  // --- Load event types (reference data) ---
  useEffect(() => {
    if (!isOpen) return;
    getNotificationEventTypesApi(moduleName, 1, 1000)
      .then((res: any) => {
        const list: NotificationEventTypeData[] =
          res?.results || (Array.isArray(res) ? res : []);
        const map: Record<string, NotificationEventTypeData> = {};
        list.forEach((item) => {
          if (item.id !== undefined && item.id !== null) {
            map[String(item.id)] = item;
          }
        });
        setEventTypeMap(map);
        setEventTypeOptions(
          list.map((item) => ({
            label: item.name || item.code || `Event Type ${item.id}`,
            value: String(item.id),
          }))
        );
      })
      .catch(() => console.error("Failed to load notification event types"));
  }, [isOpen, moduleName]);

  // --- Load scoped subject options lazily when Scope is Company / Client / Vendor ---
  useEffect(() => {
    if (!isOpen) return;
    if (formData.scopeType === "COMPANY" && companyOptions.length === 0) {
      getCompaniesApi(undefined, 1, 1000)
        .then((res: any) => {
          const list = res?.results || (Array.isArray(res) ? res : []);
          setCompanyOptions(
            list.map((c: any) => ({
              label: c.name || `Company ${c.id}`,
              value: String(c.id),
            }))
          );
        })
        .catch(() => console.error("Failed to load companies"));
    } else if (formData.scopeType === "CLIENT" && clientOptions.length === 0) {
      getClientsApi(undefined, 1, 1000)
        .then((res: any) => {
          const list = res?.results || (Array.isArray(res) ? res : []);
          setClientOptions(
            list.map((c: any) => ({
              label: c.name || `Client ${c.id}`,
              value: String(c.id),
            }))
          );
        })
        .catch(() => console.error("Failed to load clients"));
    } else if (formData.scopeType === "VENDOR" && vendorOptions.length === 0) {
      getVendorsApi(undefined, 1, 1000)
        .then((res: any) => {
          const list = res?.results || (Array.isArray(res) ? res : []);
          setVendorOptions(
            list.map((v: any) => ({
              label: v.profileName || `Vendor ${v.id}`,
              value: String(v.id),
            }))
          );
        })
        .catch(() => console.error("Failed to load vendors"));
    }
  }, [
    isOpen,
    formData.scopeType,
    companyOptions.length,
    clientOptions.length,
    vendorOptions.length,
  ]);

  const selectedEventType = formData.eventType ? eventTypeMap[formData.eventType] : undefined;
  const supportsThreshold =
    !selectedEventType ||
    (selectedEventType.eventKind !== "ACTIVITY" &&
      !DISCRETE_ALERT_CODES.has(selectedEventType.code));
  const supportsWindow =
    Boolean(selectedEventType && WINDOWED_ALERT_CODES.has(selectedEventType.code));

  // --- Hydrate form ---
  useEffect(() => {
    if (!isOpen) return;
    setFormError("");

    if (editingData) {
      const scopeType = editingData.client
        ? "CLIENT"
        : editingData.vendor
          ? "VENDOR"
          : editingData.company
            ? "COMPANY"
            : "GLOBAL";

      setFormData({
        eventType: editingData.eventType ? String(editingData.eventType) : "",
        scopeType,
        company: editingData.company ? String(editingData.company) : "",
        client: editingData.client ? String(editingData.client) : "",
        vendor: editingData.vendor ? String(editingData.vendor) : "",
        operator: editingData.operator || "",
        thresholdValue:
          editingData.thresholdValue !== null &&
          editingData.thresholdValue !== undefined
            ? String(editingData.thresholdValue)
            : "",
        windowMinutes:
          editingData.windowMinutes !== null &&
          editingData.windowMinutes !== undefined
            ? String(editingData.windowMinutes)
            : "",
        severity: editingData.severity || "WARNING",
        cooldownSeconds: String(editingData.cooldownSeconds ?? 0),
        repeatIntervalSeconds: String(editingData.repeatIntervalSeconds ?? 0),
        isEnabled: editingData.isEnabled ?? true,
      });

      setRecipients(
        (editingData.recipients || []).map((r) => ({
          id: r.id ?? null,
          recipientType: r.recipientType || "ROLE",
          roleCode: r.roleCode || "",
          user: r.user ? String(r.user) : "",
          contactType: r.contactType || "",
          channel: r.channel || "EMAIL",
          minimumSeverity: r.minimumSeverity || "",
          notifyOnOpen: r.notifyOnOpen ?? true,
          notifyOnRepeat: r.notifyOnRepeat ?? false,
          notifyOnResolve: r.notifyOnResolve ?? false,
          isEnabled: r.isEnabled ?? true,
        }))
      );
    } else {
      setFormData({
        eventType: "",
        scopeType: "GLOBAL",
        company: "",
        client: "",
        vendor: "",
        operator: "",
        thresholdValue: "",
        windowMinutes: "",
        severity: "WARNING",
        cooldownSeconds: "0",
        repeatIntervalSeconds: "0",
        isEnabled: true,
      });
      setRecipients([]);
    }
  }, [isOpen, editingData]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSelect = (name: string, value: string) => {
    if (name === "eventType" && !editingData?.id) {
      const defaultSev = eventTypeMap[value]?.defaultSeverity;
      const mappedSev =
        defaultSev === "EMERGENCY" || defaultSev === "CRITICAL"
          ? "CRITICAL"
          : defaultSev === "INFO"
            ? "WARNING"
            : defaultSev;
      setFormData((prev) => ({
        ...prev,
        eventType: value,
        severity: mappedSev || prev.severity,
      }));
      return;
    }
    setFormData({ ...formData, [name]: value });
  };

  const handleScopeChange = (value: string) => {
    // Only one of company/client/vendor may ever be set
    setFormData({
      ...formData,
      scopeType: value,
      company: value === "COMPANY" ? formData.company : "",
      client: value === "CLIENT" ? formData.client : "",
      vendor: value === "VENDOR" ? formData.vendor : "",
    });
  };

  // --- Recipients helpers ---
  const addRecipient = () => setRecipients((prev) => [...prev, emptyRecipient()]);

  const removeRecipient = (index: number) =>
    setRecipients((prev) => prev.filter((_, i) => i !== index));

  const updateRecipient = (
    index: number,
    key: keyof RecipientRow,
    value: string | boolean | null
  ) => {
    setRecipients((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [key]: value } : row))
    );
  };

  const handleRecipientTypeChange = (index: number, value: string) => {
    setRecipients((prev) =>
      prev.map((row, i) =>
        i === index
          ? {
              ...row,
              recipientType: value,
              roleCode: value === "ROLE" ? row.roleCode || "NOC" : "",
              user: value === "USER" ? row.user : "",
              contactType:
                value === "CLIENT_CONTACT"
                  ? row.contactType || "SUPPORT_EMAIL"
                  : "",
            }
          : row
      )
    );
  };

  const buildPayload = () => {
    const scopedRecipients: NotificationRuleRecipientData[] = recipients.map(
      (row) => ({
        ...(row.id ? { id: row.id } : {}),
        recipientType: row.recipientType as NotificationRuleRecipientData["recipientType"],
        roleCode:
          row.recipientType === "ROLE" && row.roleCode
            ? (row.roleCode as NotificationRuleRecipientData["roleCode"])
            : null,
        user:
          row.recipientType === "USER" && row.user ? Number(row.user) : null,
        contactType:
          row.recipientType === "CLIENT_CONTACT" && row.contactType
            ? (row.contactType as NotificationRuleRecipientData["contactType"])
            : null,
        channel: row.channel as NotificationRuleRecipientData["channel"],
        minimumSeverity: null,
        notifyOnOpen: row.notifyOnOpen,
        notifyOnRepeat: row.notifyOnRepeat,
        notifyOnResolve: row.notifyOnResolve,
        isEnabled: row.isEnabled,
      })
    );

    return {
      eventType: formData.eventType ? Number(formData.eventType) : null,
      company:
        formData.scopeType === "COMPANY" && formData.company
          ? Number(formData.company)
          : null,
      client:
        formData.scopeType === "CLIENT" && formData.client
          ? Number(formData.client)
          : null,
      vendor:
        formData.scopeType === "VENDOR" && formData.vendor
          ? Number(formData.vendor)
          : null,
      operator: supportsThreshold ? formData.operator || null : null,
      thresholdValue: supportsThreshold ? formData.thresholdValue || null : null,
      windowMinutes:
        supportsWindow && formData.windowMinutes
          ? Number(formData.windowMinutes)
          : null,
      severity: formData.severity,
      cooldownSeconds: Number(formData.cooldownSeconds || 0),
      repeatIntervalSeconds: Number(formData.repeatIntervalSeconds || 0),
      isEnabled: formData.isEnabled,
      recipients: scopedRecipients,
    };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isViewMode) return;

    setFormError("");

    if (!formData.eventType) {
      setFormError("Event Type is required.");
      return;
    }
    if (formData.scopeType === "COMPANY" && !formData.company) {
      setFormError("Company ID is required for a Company scoped rule.");
      return;
    }
    if (formData.scopeType === "CLIENT" && !formData.client) {
      setFormError("Client ID is required for a Client scoped rule.");
      return;
    }
    if (formData.scopeType === "VENDOR" && !formData.vendor) {
      setFormError("Vendor ID is required for a Vendor scoped rule.");
      return;
    }
    if (supportsThreshold && formData.operator && !formData.thresholdValue) {
      setFormError("Threshold value is required when an operator is selected.");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = buildPayload();
      if (editingData?.id) {
        await updateNotificationRuleApi(editingData.id, payload, moduleName);
        toast.success("Notification rule updated successfully!");
      } else {
        await createNotificationRuleApi(payload, moduleName);
        toast.success("Notification rule created successfully!");
      }
      onSuccess();
      onClose();
    } catch (error: any) {
      const message = extractApiError(error, "Failed to save notification rule.");
      setFormError(message);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        isViewMode
          ? "View Notification Rule"
          : editingData?.id
            ? "Edit Notification Rule"
            : "Add Notification Rule"
      }
      className="max-w-5xl"
    >
      <form
        onSubmit={handleSubmit}
        className="space-y-6 px-1 max-h-[80vh] overflow-y-auto custom-scrollbar"
      >
        {formError && (
          <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-900/20 dark:text-red-400">
            {formError}
          </div>
        )}

        <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
          <legend className="text-sm font-semibold text-primary px-2">
            Rule Definition
          </legend>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Select
              label="Event Type"
              required
              value={formData.eventType}
              onChange={(v: string) => handleSelect("eventType", v)}
              options={eventTypeOptions}
              placeholder="Select Event Type"
              disabled={isViewMode}
            />
            <Select
              label="Scope"
              value={formData.scopeType}
              onChange={handleScopeChange}
              options={SCOPE_OPTIONS}
              clearable={false}
              placeholder="Select Scope"
              disabled={isViewMode}
            />
            <Select
              label="Severity"
              value={formData.severity}
              onChange={(v: string) => handleSelect("severity", v)}
              options={SEVERITY_OPTIONS}
              clearable={false}
              placeholder="Select Severity"
              disabled={isViewMode}
            />

            {formData.scopeType === "COMPANY" && (
              <Select
                label="Company"
                value={formData.company}
                onChange={(v: string) => handleSelect("company", v)}
                options={companyOptions}
                placeholder="Select Company"
                disabled={isViewMode}
              />
            )}
            {formData.scopeType === "CLIENT" && (
              <Select
                label="Client"
                value={formData.client}
                onChange={(v: string) => handleSelect("client", v)}
                options={clientOptions}
                placeholder="Select Client"
                disabled={isViewMode}
              />
            )}
            {formData.scopeType === "VENDOR" && (
              <Select
                label="Vendor"
                value={formData.vendor}
                onChange={(v: string) => handleSelect("vendor", v)}
                options={vendorOptions}
                placeholder="Select Vendor"
                disabled={isViewMode}
              />
            )}
          </div>
          <p className="mt-3 text-xs text-text-secondary dark:text-gray-400">
            A rule may be scoped to at most one of Company, Client or Vendor.
            Choose "Global" for a rule that applies everywhere.
          </p>
        </fieldset>

        <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
          <legend className="text-sm font-semibold text-primary px-2">
            Threshold & Timing
          </legend>
          {!supportsThreshold && selectedEventType && (
            <p className="mb-3 text-xs text-text-secondary dark:text-gray-400">
              <strong>{selectedEventType.name || selectedEventType.code}</strong> triggers on state/activity
              changes — no numeric threshold is needed.
            </p>
          )}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {supportsThreshold && (
              <>
                <Select
                  label="Operator"
                  value={formData.operator}
                  onChange={(v: string) => handleSelect("operator", v)}
                  options={OPERATOR_OPTIONS}
                  placeholder="No operator"
                  disabled={isViewMode}
                />
                <Input
                  label="Threshold Value"
                  name="thresholdValue"
                  type="number"
                  step="any"
                  value={formData.thresholdValue}
                  onChange={handleChange}
                  disabled={isViewMode}
                />
              </>
            )}
            {supportsWindow && (
              <Input
                label="Window (minutes)"
                name="windowMinutes"
                type="number"
                min={1}
                placeholder="e.g. 15, 60"
                value={formData.windowMinutes}
                onChange={handleChange}
                disabled={isViewMode}
              />
            )}
            <div className="flex items-end pb-2">
              <ToggleSwitch
                label="Rule Enabled"
                checked={formData.isEnabled}
                onChange={(checked) =>
                  !isViewMode &&
                  setFormData((prev) => ({ ...prev, isEnabled: checked }))
                }
              />
            </div>
            <Input
              label="Cooldown (seconds)"
              name="cooldownSeconds"
              type="number"
              min={0}
              value={formData.cooldownSeconds}
              onChange={handleChange}
              disabled={isViewMode}
            />
            <Input
              label="Repeat Interval (seconds)"
              name="repeatIntervalSeconds"
              type="number"
              min={0}
              value={formData.repeatIntervalSeconds}
              onChange={handleChange}
              disabled={isViewMode}
            />
          </div>
        </fieldset>

        <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
          <legend className="text-sm font-semibold text-primary px-2">
            Recipients ({recipients.length})
          </legend>

          <div className="space-y-4">
            <p className="text-xs text-text-secondary dark:text-gray-400">
              Company Support Email is always notified automatically.
            </p>
            {recipients.length === 0 && (
              <p className="text-sm text-text-secondary dark:text-gray-400">
                No additional recipients configured for this rule yet.
              </p>
            )}

            {recipients.map((row, index) => (
              <div
                key={row.id ?? `new-${index}`}
                className="rounded-lg border border-gray-200 dark:border-gray-700 p-4 bg-gray-50 dark:bg-gray-900/40"
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold uppercase tracking-wider text-text-secondary dark:text-gray-400">
                    Recipient #{index + 1}
                  </span>
                  {!isViewMode && (
                    <Button
                      type="button"
                      variant="danger"
                      size="xs"
                      title="Remove recipient"
                      onClick={() => removeRecipient(index)}
                    >
                      <Trash size={14} />
                    </Button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <Select
                    label="Recipient Type"
                    value={row.recipientType}
                    onChange={(v: string) => handleRecipientTypeChange(index, v)}
                    options={RECIPIENT_TYPE_OPTIONS}
                    clearable={false}
                    disabled={isViewMode}
                  />

                  {row.recipientType === "ROLE" && (
                    <Select
                      label="Role"
                      value={row.roleCode}
                      onChange={(v: string) =>
                        updateRecipient(index, "roleCode", v)
                      }
                      options={ROLE_CODE_OPTIONS}
                      placeholder="Select Role"
                      disabled={isViewMode}
                    />
                  )}

                  {row.recipientType === "USER" && (
                    <Input
                      label="User ID"
                      type="number"
                      value={row.user}
                      onChange={(e) =>
                        updateRecipient(index, "user", e.target.value)
                      }
                      disabled={isViewMode}
                    />
                  )}

                  {row.recipientType === "CLIENT_CONTACT" && (
                    <Select
                      label="Company Email Field"
                      value={row.contactType}
                      onChange={(v: string) =>
                        updateRecipient(index, "contactType", v)
                      }
                      options={CONTACT_TYPE_OPTIONS}
                      placeholder="Select Contact Type"
                      disabled={isViewMode}
                    />
                  )}

                  <Select
                    label="Channel"
                    value={row.channel}
                    onChange={(v: string) =>
                      updateRecipient(index, "channel", v)
                    }
                    options={CHANNEL_OPTIONS}
                    clearable={false}
                    disabled={isViewMode}
                  />
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-6">
                  <label className="flex items-center gap-2 text-sm text-text-secondary dark:text-gray-300">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                      checked={row.notifyOnOpen}
                      disabled={isViewMode}
                      onChange={(e) =>
                        updateRecipient(index, "notifyOnOpen", e.target.checked)
                      }
                    />
                    Notify on Open
                  </label>
                  <label className="flex items-center gap-2 text-sm text-text-secondary dark:text-gray-300">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                      checked={row.notifyOnRepeat}
                      disabled={isViewMode}
                      onChange={(e) =>
                        updateRecipient(
                          index,
                          "notifyOnRepeat",
                          e.target.checked
                        )
                      }
                    />
                    Notify on Repeat
                  </label>
                  <label className="flex items-center gap-2 text-sm text-text-secondary dark:text-gray-300">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                      checked={row.notifyOnResolve}
                      disabled={isViewMode}
                      onChange={(e) =>
                        updateRecipient(
                          index,
                          "notifyOnResolve",
                          e.target.checked
                        )
                      }
                    />
                    Notify on Resolve
                  </label>
                  <ToggleSwitch
                    label="Enabled"
                    checked={row.isEnabled}
                    onChange={(checked) =>
                      !isViewMode &&
                      updateRecipient(index, "isEnabled", checked)
                    }
                  />
                </div>
              </div>
            ))}

            {!isViewMode && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                leftIcon={<Plus size={16} />}
                onClick={addRecipient}
              >
                Add Recipient
              </Button>
            )}
          </div>
        </fieldset>

        <div className="flex justify-end pt-4 border-t border-gray-100 dark:border-gray-700">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            className={isViewMode ? "" : "mr-2"}
          >
            {isViewMode ? "Close" : "Cancel"}
          </Button>
          {!isViewMode && (
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {isSubmitting
                ? "Saving..."
                : editingData?.id
                  ? "Update"
                  : "Create"}
            </Button>
          )}
        </div>
      </form>
    </Modal>
  );
};

export default NotificationRuleModal;
