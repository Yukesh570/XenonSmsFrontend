import React, { useState, useEffect, useCallback } from "react";
import { toast } from "react-toastify";
import { ShieldAlert, Unlock, Lock, RefreshCw } from "lucide-react";
import Modal from "../../ui/Modal";
import Button from "../../ui/Button";
import {
  getAccessAttemptsApi,
  deleteAccessAttemptApi,
  unlockAccessAttemptsApi,
  formatUserAgent,
  type AccessAttemptItem,
} from "../../../api/userLogApi/accessAttemptApi";
import { formatDateTime } from "../../../helper/dateFormatter";

interface UserAccessAttemptsModalProps {
  isOpen: boolean;
  onClose: () => void;
  username: string;
  canUnlock?: boolean;
  onChanged?: () => void;
}

export const UserAccessAttemptsModal: React.FC<UserAccessAttemptsModalProps> = ({
  isOpen,
  onClose,
  username,
  canUnlock = true,
  onChanged,
}) => {
  const [attempts, setAttempts] = useState<AccessAttemptItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [unlockingId, setUnlockingId] = useState<number | "all" | null>(null);

  const fetchAttempts = useCallback(async () => {
    if (!username) return;
    setIsLoading(true);
    try {
      const res = await getAccessAttemptsApi(1, 50, { username });
      const exact = (res?.results || []).filter(
        (item) => item.username === username
      );
      setAttempts(exact);
    } catch (error: any) {
      toast.error(
        error?.response?.data?.detail || "Failed to load access attempts."
      );
      setAttempts([]);
    } finally {
      setIsLoading(false);
    }
  }, [username]);

  useEffect(() => {
    if (isOpen && username) {
      fetchAttempts();
    }
  }, [isOpen, username, fetchAttempts]);

  const handleUnlockAttempt = async (attempt: AccessAttemptItem) => {
    setUnlockingId(attempt.id);
    try {
      const res = await deleteAccessAttemptApi(attempt.id);
      toast.success(
        res?.detail || `User '${attempt.username || username}' has been unlocked.`
      );
      fetchAttempts();
      onChanged?.();
    } catch (error: any) {
      toast.error(error?.response?.data?.detail || "Failed to unlock account.");
    } finally {
      setUnlockingId(null);
    }
  };

  const handleUnlockAll = async () => {
    if (!username) return;
    setUnlockingId("all");
    try {
      const res = await unlockAccessAttemptsApi({ username });
      toast.success(res?.detail || `User '${username}' has been unlocked.`);
      setAttempts([]);
      onChanged?.();
    } catch (error: any) {
      toast.error(error?.response?.data?.detail || "Failed to unlock account.");
    } finally {
      setUnlockingId(null);
    }
  };

  if (!isOpen) return null;

  const isLocked = attempts.some((a) => a.is_locked);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Access Attempts — ${username}`}
      className="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-text-secondary dark:text-gray-400">
            <ShieldAlert size={15} className="text-primary" />
            {isLoading ? (
              <span>Loading access attempts...</span>
            ) : attempts.length === 0 ? (
              <span>No failed login attempts recorded for this user.</span>
            ) : (
              <>
                <span>
                  {attempts.length} attempt record
                  {attempts.length > 1 ? "s" : ""} found
                </span>
                {isLocked && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300">
                    <Lock size={11} />
                    Locked Out
                  </span>
                )}
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              leftIcon={<RefreshCw size={13} />}
              onClick={fetchAttempts}
              disabled={isLoading}
            >
              Refresh
            </Button>
            {canUnlock && attempts.length > 1 && (
              <button
                type="button"
                disabled={unlockingId !== null}
                onClick={handleUnlockAll}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800 dark:hover:bg-amber-900/50 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Unlock size={12} />
                {unlockingId === "all" ? "Unlocking..." : "Unlock All"}
              </button>
            )}
          </div>
        </div>

        {!isLoading && attempts.length > 0 && (
          <div className="space-y-2 max-h-96 overflow-y-auto pr-0.5">
            {attempts.map((item) => (
              <div
                key={item.id}
                className="rounded-md border border-gray-200 dark:border-gray-700 bg-gray-50/60 dark:bg-gray-800/40 px-3 py-2.5 space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    <span className="font-medium text-text-primary dark:text-gray-200">
                      {item.attempt_time ? formatDateTime(item.attempt_time) : "-"}
                    </span>
                    <span className="font-mono text-text-secondary dark:text-gray-300">
                      IP: {item.ip_address || "-"}
                    </span>
                    <span className="font-mono text-text-secondary dark:text-gray-400">
                      {item.path_info || "-"}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-semibold text-text-primary dark:text-white">
                      {item.failures_since_start}/{item.failure_limit}
                    </span>
                    {item.is_locked ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300">
                        Locked Out
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">
                        {item.remaining_attempts} Remaining
                      </span>
                    )}
                    {canUnlock && (
                      <button
                        type="button"
                        disabled={unlockingId !== null}
                        onClick={() => handleUnlockAttempt(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 text-text-primary dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 cursor-pointer disabled:opacity-50"
                      >
                        <Unlock size={12} />
                        {unlockingId === item.id
                          ? "..."
                          : item.is_locked
                          ? "Unlock"
                          : "Clear"}
                      </button>
                    )}
                  </div>
                </div>

                {item.user_agent && (
                  <p
                    className="text-[11px] text-text-secondary dark:text-gray-400 truncate"
                    title={item.user_agent}
                  >
                    Device: {formatUserAgent(item.user_agent)}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-end pt-3 border-t border-gray-100 dark:border-gray-700">
          <Button type="button" variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
};
