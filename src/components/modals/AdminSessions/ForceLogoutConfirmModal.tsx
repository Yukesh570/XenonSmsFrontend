import React from "react";
import { AlertTriangle, LogOut } from "lucide-react";
import Modal from "../../ui/Modal";
import Button from "../../ui/Button";
import Input from "../../ui/Input";
import type { ConfirmModalTrigger } from "./UserSessionDetailModal";

interface ForceLogoutConfirmModalProps {
  confirmModal: ConfirmModalTrigger | null;
  onClose: () => void;
  revokeReason: string;
  onReasonChange: (reason: string) => void;
  confirmSelfChecked: boolean;
  onConfirmSelfChange: (checked: boolean) => void;
  isRevoking: boolean;
  onConfirm: () => void;
}

export const ForceLogoutConfirmModal: React.FC<ForceLogoutConfirmModalProps> = ({
  confirmModal,
  onClose,
  revokeReason,
  onReasonChange,
  confirmSelfChecked,
  onConfirmSelfChange,
  isRevoking,
  onConfirm,
}) => {
  return (
    <Modal
      isOpen={Boolean(confirmModal)}
      onClose={onClose}
      title={
        <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
          <LogOut size={18} />
          <span>
            {confirmModal?.mode === "single"
              ? "Confirm Force Logout"
              : confirmModal?.mode === "all"
              ? "Confirm Force Logout All Sessions"
              : "Confirm Bulk Force Logout"}
          </span>
        </div>
      }
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="danger"
            size="sm"
            isLoading={isRevoking}
            disabled={isRevoking || Boolean(confirmModal?.includesSelf && !confirmSelfChecked)}
            onClick={onConfirm}
          >
            Confirm Force Logout
          </Button>
        </>
      }
    >
      {confirmModal && (
        <div className="space-y-4 text-sm text-text-secondary dark:text-gray-300">
          {confirmModal.mode === "single" && confirmModal.session && (
            <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 space-y-1 text-xs">
              <div>
                <strong>User:</strong> {confirmModal.session.username} ({confirmModal.session.role})
              </div>
              <div>
                <strong>Device:</strong> {confirmModal.session.browser} on{" "}
                {confirmModal.session.os} ({confirmModal.session.deviceClass})
              </div>
              <div>
                <strong>IP / Location:</strong>{" "}
                {confirmModal.session.ipAddress || confirmModal.session.maskedIp} ·{" "}
                {confirmModal.session.approximateLocation}
              </div>
            </div>
          )}

          {confirmModal.mode === "all" && (
            <p>
              This will immediately revoke{" "}
              <strong className="text-text-primary dark:text-white">
                {confirmModal.sessionCount}
              </strong>{" "}
              active session(s) for{" "}
              <strong className="text-text-primary dark:text-white">
                {confirmModal.username}
              </strong>
              .
            </p>
          )}

          {confirmModal.mode === "bulk" && (
            <p>
              You are about to revoke{" "}
              <strong className="text-text-primary dark:text-white">
                {confirmModal.sessionCount}
              </strong>{" "}
              selected active session(s).
            </p>
          )}

          {confirmModal.includesSelf && (
            <div className="p-3 rounded-xl border border-red-300 bg-red-50 dark:bg-red-900/20 dark:border-red-800 text-red-700 dark:text-red-300 text-xs space-y-2">
              <div className="flex items-start gap-2 font-semibold">
                <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                <span>
                  This action includes your current Admin session. You will be logged out
                  immediately.
                </span>
              </div>
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={confirmSelfChecked}
                  onChange={(e) => onConfirmSelfChange(e.target.checked)}
                  className="rounded border-red-400 text-red-600 focus:ring-red-500"
                />
                <span>I understand that I will be signed out immediately.</span>
              </label>
            </div>
          )}

          <Input
            label="Reason (optional, recorded in audit log)"
            value={revokeReason}
            onChange={(e) => onReasonChange(e.target.value)}
            placeholder="e.g., Suspicious IP login / Admin security review"
            maxLength={500}
          />
        </div>
      )}
    </Modal>
  );
};
