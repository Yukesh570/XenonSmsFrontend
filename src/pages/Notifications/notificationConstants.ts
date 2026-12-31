// Shared option lists + helpers for the Notification / Alerting pages.

export interface Option {
  label: string;
  value: string;
}

export const SCOPE_OPTIONS: Option[] = [
  { label: "Global", value: "GLOBAL" },
  { label: "Company", value: "COMPANY" },
  { label: "Client", value: "CLIENT" },
  { label: "Vendor", value: "VENDOR" },
];

export const OPERATOR_OPTIONS: Option[] = [
  { label: "< (less than)", value: "<" },
  { label: "<= (less than or equal)", value: "<=" },
  { label: "> (greater than)", value: ">" },
  { label: ">= (greater than or equal)", value: ">=" },
  { label: "== (equal)", value: "==" },
];

export const SEVERITY_OPTIONS: Option[] = [
  { label: "Warning", value: "WARNING" },
  { label: "Critical", value: "CRITICAL" },
];

export const RECIPIENT_TYPE_OPTIONS: Option[] = [
  { label: "Role", value: "ROLE" },
  { label: "User", value: "USER" },
  { label: "Company Email", value: "CLIENT_CONTACT" },
];

export const ROLE_CODE_OPTIONS: Option[] = [
  { label: "Admin", value: "ADMIN" },
  { label: "NOC", value: "NOC" },
  { label: "Account Manager", value: "AM" },
  { label: "Support", value: "SUPPORT" },
  { label: "Finance", value: "FINANCE" },
  { label: "Management", value: "MANAGEMENT" },
  { label: "Legal", value: "LEGAL" },
];

export const CONTACT_TYPE_OPTIONS: Option[] = [
  { label: "Company Email (companyEmail)", value: "COMPANY_EMAIL" },
  { label: "Billing Email (billingEmail)", value: "BILLING_EMAIL" },
  { label: "Support Email (supportEmail)", value: "SUPPORT_EMAIL" },
];

export const CHANNEL_OPTIONS: Option[] = [
  { label: "In App", value: "IN_APP" },
  { label: "Email", value: "EMAIL" },
];

export const INCIDENT_STATUS_OPTIONS: Option[] = [
  { label: "Open", value: "OPEN" },
  { label: "Acknowledged", value: "ACKNOWLEDGED" },
  { label: "Resolved", value: "RESOLVED" },
  { label: "Suppressed", value: "SUPPRESSED" },
];

export const DELIVERY_STATUS_OPTIONS: Option[] = [
  { label: "Queued", value: "QUEUED" },
  { label: "Processing", value: "PROCESSING" },
  { label: "Sent", value: "SENT" },
  { label: "Delivered", value: "DELIVERED" },
  { label: "Failed", value: "FAILED" },
  { label: "Skipped", value: "SKIPPED" },
];

export const DELIVERY_REASON_OPTIONS: Option[] = [
  { label: "Open", value: "OPEN" },
  { label: "Repeat", value: "REPEAT" },
  { label: "Escalation", value: "ESCALATION" },
  { label: "Resolved", value: "RESOLVED" },
];

export const ENABLED_OPTIONS: Option[] = [
  { label: "Enabled", value: "true" },
  { label: "Disabled", value: "false" },
];

export const ACTIVE_OPTIONS: Option[] = [
  { label: "Active", value: "true" },
  { label: "Inactive", value: "false" },
];

export const EVENT_KIND_OPTIONS: Option[] = [
  { label: "Alert", value: "ALERT" },
  { label: "Activity", value: "ACTIVITY" },
];

export const EVENT_CATEGORY_OPTIONS: Option[] = [
  { label: "Technical", value: "TECHNICAL" },
  { label: "Finance", value: "FINANCE" },
  { label: "Support", value: "SUPPORT" },
  { label: "Commercial", value: "COMMERCIAL" },
  { label: "Security", value: "SECURITY" },
  { label: "System", value: "SYSTEM" },
];

// Turns a DRF error payload into a readable message (e.g. the backend's
// "at most one of company/client/vendor" validation error).
export const extractApiError = (error: any, fallback: string): string => {
  const data = error?.response?.data;
  if (!data) return error?.message || fallback;
  if (typeof data === "string") return data;
  if (Array.isArray(data)) return data.join(" ");
  if (typeof data === "object") {
    const parts: string[] = [];
    Object.entries(data).forEach(([key, value]) => {
      const text = Array.isArray(value) ? value.join(" ") : String(value);
      parts.push(
        key === "detail" || key === "non_field_errors" ? text : `${key}: ${text}`
      );
    });
    if (parts.length) return parts.join(" | ");
  }
  return fallback;
};
