import React, { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import { Copy, KeyRound, RefreshCw, ShieldOff, Trash2, Webhook } from "lucide-react";

import Modal from "../ui/Modal";
import Button from "../ui/Button";
import Input from "../ui/Input";
import Select from "../ui/Select";
import ModalDataTable from "../ui/ModalDataTable";
import ContextMenu, { type ContextMenuItem } from "../ui/ContextMenu";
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

  // Table state: API Keys
  const [keyColumns, setKeyColumns] = useState<string[]>([
    "sn",
    "name",
    "prefix",
    "webhook_url",
    "status",
    "last_used",
  ]);
  const [keySortConfig, setKeySortConfig] = useState<{
    key: string;
    direction: "asc" | "desc";
  } | null>(null);

  // Table state: Webhook DLR Logs
  const [logColumns, setLogColumns] = useState<string[]>([
    "sn",
    "message_id",
    "webhook_url",
    "attempt",
    "http",
    "latency",
    "result",
    "error",
    "time",
  ]);
  const [logSortConfig, setLogSortConfig] = useState<{
    key: string;
    direction: "asc" | "desc";
  } | null>(null);

  // Context Menu state
  const [contextMenuPos, setContextMenuPos] = useState<{ x: number; y: number } | null>(null);
  const [selectedKeyItem, setSelectedKeyItem] = useState<HttpApiKeyData | null>(null);
  const [selectedLogItem, setSelectedLogItem] = useState<HttpDlrLogData | null>(null);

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

  const KEY_COLUMN_LABELS: Record<string, string> = {
    sn: "SN",
    name: "Name",
    prefix: "Prefix",
    webhook_url: "Webhook URL",
    status: "Status",
    last_used: "Last Used",
  };

  const LOG_COLUMN_LABELS: Record<string, string> = {
    sn: "SN",
    message_id: "Message ID",
    webhook_url: "Webhook URL",
    attempt: "Attempt",
    http: "HTTP",
    latency: "Latency",
    result: "Result",
    error: "Error",
    time: "Time",
  };

  const handleReorderKeyColumns = (fromIndex: number, toIndex: number) => {
    if (fromIndex === 0 || toIndex === 0) return; // Keep SN locked
    const updated = [...keyColumns];
    const [moved] = updated.splice(fromIndex, 1);
    updated.splice(toIndex, 0, moved);
    setKeyColumns(updated);
  };

  const handleReorderLogColumns = (fromIndex: number, toIndex: number) => {
    if (fromIndex === 0 || toIndex === 0) return; // Keep SN locked
    const updated = [...logColumns];
    const [moved] = updated.splice(fromIndex, 1);
    updated.splice(toIndex, 0, moved);
    setLogColumns(updated);
  };

  const handleKeySort = (columnIndex: number) => {
    const colKey = keyColumns[columnIndex];
    if (!colKey || colKey === "sn") return;
    setKeySortConfig((prev) => {
      if (prev?.key === colKey) {
        return prev.direction === "asc"
          ? { key: colKey, direction: "desc" }
          : null;
      }
      return { key: colKey, direction: "asc" };
    });
  };

  const handleLogSort = (columnIndex: number) => {
    const colKey = logColumns[columnIndex];
    if (!colKey || colKey === "sn") return;
    setLogSortConfig((prev) => {
      if (prev?.key === colKey) {
        return prev.direction === "asc"
          ? { key: colKey, direction: "desc" }
          : null;
      }
      return { key: colKey, direction: "asc" };
    });
  };

  const sortedKeys = useMemo(() => {
    if (!keySortConfig) return keys;
    const { key, direction } = keySortConfig;
    const mult = direction === "asc" ? 1 : -1;
    return [...keys].sort((a, b) => {
      let valA: string | number = "";
      let valB: string | number = "";
      switch (key) {
        case "name":
          valA = (a.name || "").toLowerCase();
          valB = (b.name || "").toLowerCase();
          break;
        case "prefix":
          valA = (a.key_prefix || "").toLowerCase();
          valB = (b.key_prefix || "").toLowerCase();
          break;
        case "webhook_url":
          valA = (a.default_dlr_webhook_url || "").toLowerCase();
          valB = (b.default_dlr_webhook_url || "").toLowerCase();
          break;
        case "status":
          valA = a.is_active ? 1 : 0;
          valB = b.is_active ? 1 : 0;
          break;
        case "last_used":
          valA = a.last_used_at ? new Date(a.last_used_at).getTime() : 0;
          valB = b.last_used_at ? new Date(b.last_used_at).getTime() : 0;
          break;
      }
      if (valA < valB) return -1 * mult;
      if (valA > valB) return 1 * mult;
      return 0;
    });
  }, [keys, keySortConfig]);

  const sortedLogs = useMemo(() => {
    if (!logSortConfig) return logs;
    const { key, direction } = logSortConfig;
    const mult = direction === "asc" ? 1 : -1;
    return [...logs].sort((a, b) => {
      let valA: string | number = "";
      let valB: string | number = "";
      switch (key) {
        case "message_id":
          valA = String(a.message_id || a.message || "").toLowerCase();
          valB = String(b.message_id || b.message || "").toLowerCase();
          break;
        case "webhook_url":
          valA = (a.webhook_url || "").toLowerCase();
          valB = (b.webhook_url || "").toLowerCase();
          break;
        case "attempt":
          valA = a.attempt_number ?? 0;
          valB = b.attempt_number ?? 0;
          break;
        case "http":
          valA = a.response_status_code ?? 0;
          valB = b.response_status_code ?? 0;
          break;
        case "latency":
          valA = a.latency_ms ?? 0;
          valB = b.latency_ms ?? 0;
          break;
        case "result":
          valA = a.success ? 1 : 0;
          valB = b.success ? 1 : 0;
          break;
        case "error":
          valA = (a.error_message || "").toLowerCase();
          valB = (b.error_message || "").toLowerCase();
          break;
        case "time":
          valA = a.created_at ? new Date(a.created_at).getTime() : 0;
          valB = b.created_at ? new Date(b.created_at).getTime() : 0;
          break;
      }
      if (valA < valB) return -1 * mult;
      if (valA > valB) return 1 * mult;
      return 0;
    });
  }, [logs, logSortConfig]);

  const handleKeyContextMenu = (e: React.MouseEvent, item: HttpApiKeyData) => {
    e.preventDefault();
    setSelectedLogItem(null);
    setSelectedKeyItem(item);
    setContextMenuPos({ x: e.clientX, y: e.clientY });
  };

  const handleLogContextMenu = (e: React.MouseEvent, item: HttpDlrLogData) => {
    e.preventDefault();
    setSelectedKeyItem(null);
    setSelectedLogItem(item);
    setContextMenuPos({ x: e.clientX, y: e.clientY });
  };

  const contextMenuItems: ContextMenuItem[] = useMemo(() => {
    if (selectedKeyItem) {
      const items: ContextMenuItem[] = [
        {
          label: "Copy Prefix",
          icon: <Copy size={14} />,
          onClick: () => {
            handleCopy(selectedKeyItem.key_prefix, "Key Prefix");
            setContextMenuPos(null);
          },
        },
      ];
      if (selectedKeyItem.default_dlr_webhook_url) {
        items.push({
          label: "Copy Webhook URL",
          icon: <Copy size={14} />,
          onClick: () => {
            handleCopy(selectedKeyItem.default_dlr_webhook_url!, "Webhook URL");
            setContextMenuPos(null);
          },
        });
      }
      if (canUpdate && selectedKeyItem.is_active) {
        items.push({
          label: "Revoke Key",
          icon: <ShieldOff size={14} className="text-amber-500" />,
          onClick: () => {
            handleRevoke(selectedKeyItem.id);
            setContextMenuPos(null);
          },
        });
      }
      if (canUpdate) {
        items.push({
          label: "Delete Key",
          icon: <Trash2 size={14} />,
          variant: "danger",
          onClick: () => {
            handleDelete(selectedKeyItem.id);
            setContextMenuPos(null);
          },
        });
      }
      return items;
    }

    if (selectedLogItem) {
      const items: ContextMenuItem[] = [
        {
          label: "Copy Message ID",
          icon: <Copy size={14} />,
          onClick: () => {
            handleCopy(
              String(selectedLogItem.message_id || selectedLogItem.message || ""),
              "Message ID"
            );
            setContextMenuPos(null);
          },
        },
      ];
      if (selectedLogItem.webhook_url) {
        items.push({
          label: "Copy Webhook URL",
          icon: <Copy size={14} />,
          onClick: () => {
            handleCopy(selectedLogItem.webhook_url, "Webhook URL");
            setContextMenuPos(null);
          },
        });
      }
      if (selectedLogItem.error_message) {
        items.push({
          label: "Copy Error Message",
          icon: <Copy size={14} />,
          onClick: () => {
            handleCopy(selectedLogItem.error_message!, "Error Message");
            setContextMenuPos(null);
          },
        });
      }
      return items;
    }

    return [];
  }, [selectedKeyItem, selectedLogItem, canUpdate]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`HTTP SMS — ${client.name}`}
      className="max-w-5xl"
    >
      <div className="space-y-4" onClick={() => setContextMenuPos(null)}>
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
                : "border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200"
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
                : "border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200"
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

            <ModalDataTable
              data={sortedKeys}
              headers={keyColumns.map((c) => KEY_COLUMN_LABELS[c] || c)}
              columnKeys={keyColumns}
              onReorderColumns={handleReorderKeyColumns}
              onSort={handleKeySort}
              sortColumnIndex={
                keySortConfig
                  ? keyColumns.findIndex((c) => c === keySortConfig.key)
                  : null
              }
              sortDirection={keySortConfig?.direction || null}
              isLoading={isLoadingKeys}
              serverSide={false}
              storageKey="client_http_api_keys_table"
              resizableColumns={true}
              emptyMessage="No HTTP API keys created for this client yet."
              renderRow={(k, index) => (
                <tr
                  key={k.id}
                  onContextMenu={(e) => handleKeyContextMenu(e, k)}
                  className="border-b border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50 cursor-context-menu transition-colors"
                >
                  {keyColumns.map((colKey) => {
                    switch (colKey) {
                      case "sn":
                        return (
                          <td
                            key={colKey}
                            className="px-3 py-2 text-xs text-gray-500 text-center"
                          >
                            {index + 1}
                          </td>
                        );
                      case "name":
                        return (
                          <td key={colKey} className="px-3 py-2 font-medium">
                            {k.name}
                          </td>
                        );
                      case "prefix":
                        return (
                          <td key={colKey} className="px-3 py-2 font-mono text-xs">
                            {k.key_prefix}...
                          </td>
                        );
                      case "webhook_url":
                        return (
                          <td
                            key={colKey}
                            className="px-3 py-2 text-xs truncate"
                            title={k.default_dlr_webhook_url || ""}
                          >
                            {k.default_dlr_webhook_url || "-"}
                          </td>
                        );
                      case "status":
                        return (
                          <td key={colKey} className="px-3 py-2">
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
                        );
                      case "last_used":
                        return (
                          <td
                            key={colKey}
                            className="px-3 py-2 text-xs text-gray-500 whitespace-nowrap"
                          >
                            {k.last_used_at ? formatDateTime(k.last_used_at) : "Never"}
                          </td>
                        );
                      default:
                        return null;
                    }
                  })}
                </tr>
              )}
            />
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

            <ModalDataTable
              data={sortedLogs}
              headers={logColumns.map((c) => LOG_COLUMN_LABELS[c] || c)}
              columnKeys={logColumns}
              onReorderColumns={handleReorderLogColumns}
              onSort={handleLogSort}
              sortColumnIndex={
                logSortConfig
                  ? logColumns.findIndex((c) => c === logSortConfig.key)
                  : null
              }
              sortDirection={logSortConfig?.direction || null}
              isLoading={isLoadingLogs}
              serverSide={false}
              storageKey="client_http_dlr_logs_table"
              resizableColumns={true}
              emptyMessage="No webhook delivery attempts recorded yet."
              renderRow={(log, index) => (
                <tr
                  key={log.id}
                  onContextMenu={(e) => handleLogContextMenu(e, log)}
                  className="border-b border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50 cursor-context-menu transition-colors text-xs"
                >
                  {logColumns.map((colKey) => {
                    switch (colKey) {
                      case "sn":
                        return (
                          <td
                            key={colKey}
                            className="px-3 py-2 text-gray-500 text-center"
                          >
                            {index + 1}
                          </td>
                        );
                      case "message_id":
                        return (
                          <td key={colKey} className="px-3 py-2 font-mono">
                            {log.message_id || log.message}
                          </td>
                        );
                      case "webhook_url":
                        return (
                          <td
                            key={colKey}
                            className="px-3 py-2 truncate"
                            title={log.webhook_url}
                          >
                            {log.webhook_url}
                          </td>
                        );
                      case "attempt":
                        return (
                          <td key={colKey} className="px-3 py-2">
                            #{log.attempt_number}
                          </td>
                        );
                      case "http":
                        return (
                          <td key={colKey} className="px-3 py-2">
                            {log.response_status_code ?? "-"}
                          </td>
                        );
                      case "latency":
                        return (
                          <td key={colKey} className="px-3 py-2">
                            {log.latency_ms != null ? `${log.latency_ms} ms` : "-"}
                          </td>
                        );
                      case "result":
                        return (
                          <td key={colKey} className="px-3 py-2">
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
                        );
                      case "error":
                        return (
                          <td
                            key={colKey}
                            className="px-3 py-2 truncate text-rose-600"
                            title={log.error_message || ""}
                          >
                            {log.error_message || "-"}
                          </td>
                        );
                      case "time":
                        return (
                          <td
                            key={colKey}
                            className="px-3 py-2 text-gray-500 whitespace-nowrap"
                          >
                            {formatDateTime(log.created_at)}
                          </td>
                        );
                      default:
                        return null;
                    }
                  })}
                </tr>
              )}
            />
          </div>
        )}

        <div className="flex justify-end pt-2 border-t border-gray-200 dark:border-gray-700">
          <Button type="button" variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>

      <ContextMenu
        position={contextMenuPos}
        items={contextMenuItems}
        onClose={() => {
          setContextMenuPos(null);
          setSelectedKeyItem(null);
          setSelectedLogItem(null);
        }}
      />
    </Modal>
  );
};
