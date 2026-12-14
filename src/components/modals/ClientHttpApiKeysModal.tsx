import React, { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { Copy, KeyRound, RefreshCw, ShieldOff, Trash2, Webhook } from "lucide-react";

import Modal from "../ui/Modal";
import Button from "../ui/Button";
import Input from "../ui/Input";
import Select from "../ui/Select";
import {
  createClientHttpApiKeyApi,
  deleteClientHttpApiKeyApi,
  getClientHttpApiKeysApi,
  getHttpDlrLogsApi,
  revokeClientHttpApiKeyApi,
  type CreateHttpApiKeyResponse,
  type HttpApiKeyData,
  type HttpDlrLogData,
} from "../../api/clientApi/clientApi";
import { formatDateTime } from "../../helper/dateFormatter";

interface ClientHttpApiKeysModalProps {
  isOpen: boolean;
  onClose: () => void;
  client: {
    id: number;
    name: string;
    allowed_channels?: "SMPP" | "HTTP" | "BOTH";
  } | null;
  canUpdate?: boolean;
}

export const ClientHttpApiKeysModal: React.FC<ClientHttpApiKeysModalProps> = ({
  isOpen,
  onClose,
  client,
  canUpdate = true,
}) => {
  const [activeTab, setActiveTab] = useState<"keys" | "logs">("keys");

  // Keys state
  const [keys, setKeys] = useState<HttpApiKeyData[]>([]);
  const [isLoadingKeys, setIsLoadingKeys] = useState(false);
  const [keyName, setKeyName] = useState("");
  const [webhookUrl, setWebhookUrl] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [newlyCreatedKey, setNewlyCreatedKey] =
    useState<CreateHttpApiKeyResponse | null>(null);

  // Logs state
  const [logs, setLogs] = useState<HttpDlrLogData[]>([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState(false);
  const [logMessageIdFilter, setLogMessageIdFilter] = useState("");
  const [logSuccessFilter, setLogSuccessFilter] = useState("");

  const fetchKeys = async () => {
    if (!client?.id) return;
    setIsLoadingKeys(true);
    try {
      const res = await getClientHttpApiKeysApi(client.id);
      const list = Array.isArray(res) ? res : res?.results || [];
      setKeys(list);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Failed to load HTTP API keys.");
    } finally {
      setIsLoadingKeys(false);
    }
  };

  const fetchLogs = async () => {
    if (!client?.id) return;
    setIsLoadingLogs(true);
    try {
      const res = await getHttpDlrLogsApi({
        client: client.id,
        message_id: logMessageIdFilter.trim() || undefined,
        success: logSuccessFilter || undefined,
        page_size: 50,
      });
      const list = Array.isArray(res) ? res : res?.results || [];
      setLogs(list);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Failed to load webhook DLR logs.");
    } finally {
      setIsLoadingLogs(false);
    }
  };

  useEffect(() => {
    if (isOpen && client?.id) {
      setActiveTab("keys");
      setNewlyCreatedKey(null);
      setKeyName("");
      setWebhookUrl("");
      setLogMessageIdFilter("");
      setLogSuccessFilter("");
      fetchKeys();
    }
  }, [isOpen, client?.id]);

  useEffect(() => {
    if (isOpen && client?.id && activeTab === "logs") {
      fetchLogs();
    }
  }, [activeTab, isOpen, client?.id]);

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied to clipboard`);
    } catch {
      toast.error("Failed to copy to clipboard");
    }
  };

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!client?.id) return;
    if (!keyName.trim()) {
      toast.error("Please enter a key name.");
      return;
    }

    setIsCreating(true);
    try {
      const created = await createClientHttpApiKeyApi({
        client: client.id,
        name: keyName.trim(),
        default_dlr_webhook_url: webhookUrl.trim() || null,
      });
      setNewlyCreatedKey(created);
      setKeyName("");
      setWebhookUrl("");
      toast.success("HTTP API key created. Save the secret now!");
      fetchKeys();
    } catch (err: any) {
      const msg =
        err?.response?.data?.default_dlr_webhook_url?.[0] ||
        err?.response?.data?.detail ||
        "Failed to create HTTP API key.";
      toast.error(msg);
    } finally {
      setIsCreating(false);
    }
  };

  const handleRevoke = async (keyId: number) => {
    try {
      await revokeClientHttpApiKeyApi(keyId);
      toast.success("API key revoked.");
      fetchKeys();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Failed to revoke API key.");
    }
  };

  const handleDelete = async (keyId: number) => {
    try {
      await deleteClientHttpApiKeyApi(keyId);
      toast.success("API key deleted.");
      fetchKeys();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Failed to delete API key.");
    }
  };

  if (!client) return null;

  const isHttpEnabled =
    client.allowed_channels === "HTTP" || client.allowed_channels === "BOTH";

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`HTTP SMS — ${client.name}`}
      className="max-w-4xl"
    >
      <div className="space-y-4">
        {!isHttpEnabled && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-900/20 dark:border-amber-700 px-4 py-3 text-sm text-amber-800 dark:text-amber-200">
            <strong>HTTP channel is currently disabled</strong> for this client (
            <code>allowed_channels = {client.allowed_channels || "SMPP"}</code>). Edit
            the client and set <strong>Allowed Channels</strong> to{" "}
            <strong>HTTP Only</strong> or <strong>SMPP &amp; HTTP</strong> before
            sending requests.
          </div>
        )}

        {/* Tabs */}
        <div className="flex border-b border-gray-200 dark:border-gray-700 space-x-4">
          <button
            type="button"
            onClick={() => setActiveTab("keys")}
            className={`flex items-center gap-2 pb-2 text-sm font-medium border-b-2 transition-colors ${
              activeTab === "keys"
                ? "border-primary text-primary"
                : "border-transparent text-text-secondary hover:text-text-primary"
            }`}
          >
            <KeyRound size={15} />
            API Keys ({keys.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("logs")}
            className={`flex items-center gap-2 pb-2 text-sm font-medium border-b-2 transition-colors ${
              activeTab === "logs"
                ? "border-primary text-primary"
                : "border-transparent text-text-secondary hover:text-text-primary"
            }`}
          >
            <Webhook size={15} />
            Webhook DLR Logs
          </button>
        </div>

        {/* TAB 1: API KEYS */}
        {activeTab === "keys" && (
          <div className="space-y-4">
            {newlyCreatedKey && (
              <div className="rounded-lg border border-emerald-300 bg-emerald-50 dark:bg-emerald-900/20 dark:border-emerald-700 p-4 space-y-2">
                <div className="text-sm font-semibold text-emerald-800 dark:text-emerald-200">
                  Save these credentials now — the raw API key will not be shown again:
                </div>
                <div className="flex items-center justify-between gap-2 bg-white dark:bg-gray-900 rounded px-3 py-2 border border-emerald-200 dark:border-emerald-800">
                  <div className="text-xs font-mono break-all">
                    <span className="text-gray-500 mr-2">API Key:</span>
                    {newlyCreatedKey.raw_api_key}
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => handleCopy(newlyCreatedKey.raw_api_key, "API Key")}
                  >
                    <Copy size={14} />
                  </Button>
                </div>
                <div className="flex items-center justify-between gap-2 bg-white dark:bg-gray-900 rounded px-3 py-2 border border-emerald-200 dark:border-emerald-800">
                  <div className="text-xs font-mono break-all">
                    <span className="text-gray-500 mr-2">Webhook Secret:</span>
                    {newlyCreatedKey.webhook_secret}
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() =>
                      handleCopy(newlyCreatedKey.webhook_secret, "Webhook Secret")
                    }
                  >
                    <Copy size={14} />
                  </Button>
                </div>
              </div>
            )}

            {canUpdate && (
              <form
                onSubmit={handleCreateKey}
                className="border border-gray-200 dark:border-gray-700 rounded-lg p-4 space-y-3"
              >
                <div className="text-sm font-semibold text-primary">
                  Generate New HTTP API Key
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <Input
                    label="Key Name"
                    name="keyName"
                    value={keyName}
                    onChange={(e) => setKeyName(e.target.value)}
                    placeholder="e.g. Production OTP"
                    required
                  />
                  <Input
                    label="Default DLR Webhook URL (optional)"
                    name="webhookUrl"
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                    placeholder="https://api.customer.com/sms/dlr"
                  />
                </div>
                <div className="flex justify-end">
                  <Button type="submit" variant="primary" disabled={isCreating}>
                    {isCreating ? "Generating..." : "Create API Key"}
                  </Button>
                </div>
              </form>
            )}

            <div className="overflow-x-auto border border-gray-200 dark:border-gray-700 rounded-lg">
              <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700 text-sm">
                <thead className="bg-gray-50 dark:bg-gray-800/60">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">Name</th>
                    <th className="px-3 py-2 text-left font-medium">Prefix</th>
                    <th className="px-3 py-2 text-left font-medium">Webhook URL</th>
                    <th className="px-3 py-2 text-left font-medium">Status</th>
                    <th className="px-3 py-2 text-left font-medium">Last Used</th>
                    <th className="px-3 py-2 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                  {isLoadingKeys ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-6 text-center text-gray-500">
                        Loading API keys...
                      </td>
                    </tr>
                  ) : keys.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-6 text-center text-gray-500">
                        No HTTP API keys created for this client yet.
                      </td>
                    </tr>
                  ) : (
                    keys.map((k) => (
                      <tr key={k.id}>
                        <td className="px-3 py-2 font-medium">{k.name}</td>
                        <td className="px-3 py-2 font-mono text-xs">{k.key_prefix}...</td>
                        <td className="px-3 py-2 text-xs max-w-[220px] truncate" title={k.default_dlr_webhook_url || ""}>
                          {k.default_dlr_webhook_url || "-"}
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                              k.is_active
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                                : "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300"
                            }`}
                          >
                            {k.is_active ? "Active" : "Revoked"}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-xs text-gray-500">
                          {k.last_used_at ? formatDateTime(k.last_used_at) : "Never"}
                        </td>
                        <td className="px-3 py-2 text-right space-x-2 whitespace-nowrap">
                          {canUpdate && k.is_active && (
                            <button
                              type="button"
                              onClick={() => handleRevoke(k.id)}
                              className="inline-flex items-center gap-1 text-xs text-amber-600 hover:underline"
                              title="Revoke key"
                            >
                              <ShieldOff size={13} />
                              Revoke
                            </button>
                          )}
                          {canUpdate && (
                            <button
                              type="button"
                              onClick={() => handleDelete(k.id)}
                              className="inline-flex items-center gap-1 text-xs text-rose-600 hover:underline"
                              title="Delete key"
                            >
                              <Trash2 size={13} />
                              Delete
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: WEBHOOK DLR LOGS */}
        {activeTab === "logs" && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-56">
                <Input
                  label="Message ID"
                  name="logMessageIdFilter"
                  value={logMessageIdFilter}
                  onChange={(e) => setLogMessageIdFilter(e.target.value)}
                  placeholder="Filter by message_id"
                />
              </div>
              <div className="w-40">
                <Select
                  label="Outcome"
                  value={logSuccessFilter}
                  onChange={(v) => setLogSuccessFilter(v)}
                  options={[
                    { label: "All", value: "" },
                    { label: "Success", value: "true" },
                    { label: "Failed", value: "false" },
                  ]}
                />
              </div>
              <Button type="button" variant="secondary" onClick={fetchLogs}>
                <RefreshCw size={14} className="mr-1 inline" />
                Refresh
              </Button>
            </div>

            <div className="overflow-x-auto border border-gray-200 dark:border-gray-700 rounded-lg">
              <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700 text-xs">
                <thead className="bg-gray-50 dark:bg-gray-800/60">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">Message ID</th>
                    <th className="px-3 py-2 text-left font-medium">Webhook URL</th>
                    <th className="px-3 py-2 text-left font-medium">Attempt</th>
                    <th className="px-3 py-2 text-left font-medium">HTTP</th>
                    <th className="px-3 py-2 text-left font-medium">Latency</th>
                    <th className="px-3 py-2 text-left font-medium">Result</th>
                    <th className="px-3 py-2 text-left font-medium">Error</th>
                    <th className="px-3 py-2 text-left font-medium">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                  {isLoadingLogs ? (
                    <tr>
                      <td colSpan={8} className="px-3 py-6 text-center text-gray-500">
                        Loading webhook logs...
                      </td>
                    </tr>
                  ) : logs.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-3 py-6 text-center text-gray-500">
                        No webhook delivery attempts recorded yet.
                      </td>
                    </tr>
                  ) : (
                    logs.map((log) => (
                      <tr key={log.id}>
                        <td className="px-3 py-2 font-mono">{log.message_id || log.message}</td>
                        <td className="px-3 py-2 max-w-[200px] truncate" title={log.webhook_url}>
                          {log.webhook_url}
                        </td>
                        <td className="px-3 py-2">#{log.attempt_number}</td>
                        <td className="px-3 py-2">{log.response_status_code ?? "-"}</td>
                        <td className="px-3 py-2">
                          {log.latency_ms != null ? `${log.latency_ms} ms` : "-"}
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full font-medium ${
                              log.success
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                                : "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300"
                            }`}
                          >
                            {log.success ? "Success" : "Failed"}
                          </span>
                        </td>
                        <td className="px-3 py-2 max-w-[200px] truncate text-rose-600">
                          {log.error_message || "-"}
                        </td>
                        <td className="px-3 py-2 text-gray-500 whitespace-nowrap">
                          {formatDateTime(log.created_at)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="flex justify-end pt-2 border-t border-gray-200 dark:border-gray-700">
          <Button type="button" variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
};
