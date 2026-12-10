import React, { useEffect, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import Modal from "../../ui/Modal";
import Input from "../../ui/Input";
import Button from "../../ui/Button";

export type TwoFactorAction = "totp" | "enable_email" | "disable" | null;

interface TwoFactorPasswordModalProps {
  action: TwoFactorAction;
  isLoading: boolean;
  onClose: () => void;
  onConfirm: (password: string) => void;
}

const TwoFactorPasswordModal: React.FC<TwoFactorPasswordModalProps> = ({
  action,
  isLoading,
  onClose,
  onConfirm,
}) => {
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showDisableConfirm, setShowDisableConfirm] = useState(false);

  useEffect(() => {
    setPassword("");
    setShowPassword(false);
    setShowDisableConfirm(false);
  }, [action]);

  const handleClose = () => {
    if (isLoading) return;
    setPassword("");
    setShowPassword(false);
    setShowDisableConfirm(false);
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) return;
    if (action === "disable" && !showDisableConfirm) {
      setShowDisableConfirm(true);
      return;
    }
    onConfirm(password);
  };

  const title = showDisableConfirm
    ? "Disable Two-Factor Authentication?"
    : action === "totp"
    ? "Confirm Password for Authenticator Setup"
    : action === "enable_email"
    ? "Confirm Password for Email OTP"
    : "Confirm Password to Disable 2FA";

  return (
    <Modal
      isOpen={action !== null}
      onClose={handleClose}
      title={title}
      className="max-w-lg"
    >
      {showDisableConfirm ? (
        <div className="space-y-4">
          <p className="text-xs text-text-secondary dark:text-gray-400 leading-relaxed">
            Are you sure you want to disable two-factor authentication? Your account will be less secure without it.
          </p>
          <div className="flex justify-end gap-2 pt-3 border-t border-gray-100 dark:border-gray-700/60">
            <Button
              type="button"
              variant="secondary"
              disabled={isLoading}
              onClick={() => setShowDisableConfirm(false)}
            >
              Back
            </Button>
            <Button
              type="button"
              variant="danger"
              isLoading={isLoading}
              disabled={isLoading}
              onClick={() => onConfirm(password)}
            >
              Disable 2FA
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <p className="text-xs text-text-secondary dark:text-gray-400 leading-relaxed">
            Enter your current password to continue.
          </p>
          <Input
            id="two-factor-modal-password"
            label="Current Password"
            type={showPassword ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your current password"
            autoComplete="current-password"
            autoFocus
            rightIcon={
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 focus:outline-none transition-colors"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            }
          />
          <div className="flex justify-end gap-2 pt-3 border-t border-gray-100 dark:border-gray-700/60">
            <Button
              type="button"
              variant="secondary"
              disabled={isLoading}
              onClick={handleClose}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              isLoading={isLoading}
              disabled={isLoading || !password}
            >
              Continue
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
};

export default TwoFactorPasswordModal;
