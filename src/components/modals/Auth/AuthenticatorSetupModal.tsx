import React, { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Copy } from "lucide-react";
import { toast } from "react-toastify";
import Modal from "../../ui/Modal";
import Input from "../../ui/Input";
import Button from "../../ui/Button";
import { type TotpSetupResponse } from "../../../api/loginAPi/login";

interface TotpSetupModalProps {
  totpSetup: TotpSetupResponse | null;
  isLoading: boolean;
  onClose: () => void;
  onConfirm: (otp: string) => void;
}

const TotpSetupModal: React.FC<TotpSetupModalProps> = ({
  totpSetup,
  isLoading,
  onClose,
  onConfirm,
}) => {
  const [otp, setOtp] = useState("");

  useEffect(() => {
    setOtp("");
  }, [totpSetup]);

  const handleClose = () => {
    if (isLoading) return;
    setOtp("");
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.length !== 6) return;
    onConfirm(otp);
  };

  return (
    <Modal
      isOpen={totpSetup !== null}
      onClose={handleClose}
      title="Set Up Authenticator App"
      className="max-w-xl"
    >
      {totpSetup && (
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="flex flex-col sm:flex-row items-start gap-5">
            <div className="flex flex-col items-center gap-2 shrink-0 mx-auto sm:mx-0">
              <div className="p-3 bg-white rounded-xl border border-gray-200 shadow-sm">
                <QRCodeSVG value={totpSetup.otpauthUrl} size={156} />
              </div>
              <span className="text-[11px] font-medium text-text-secondary dark:text-gray-400">
                Scan with Authenticator App
              </span>
            </div>

            <div className="flex-1 min-w-0 w-full space-y-3.5">
              <div className="space-y-2 text-xs text-text-secondary dark:text-gray-400">
                <div className="flex items-start gap-2">
                  <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-primary/10 text-primary font-semibold text-[10px] shrink-0 mt-0.5">
                    1
                  </span>
                  <span>Open Google Authenticator, Authy, or Microsoft Authenticator.</span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-primary/10 text-primary font-semibold text-[10px] shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    Tap <span className="font-medium text-text-primary dark:text-gray-200">+</span> and scan the QR code, or enter the setup key manually.
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-primary/10 text-primary font-semibold text-[10px] shrink-0 mt-0.5">
                    3
                  </span>
                  <span>Enter the 6-digit code from your app below to activate.</span>
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-text-secondary dark:text-gray-400 mb-1.5">
                  Manual setup key
                </span>
                <div className="flex items-center gap-2">
                  <code className="px-2.5 py-1.5 rounded-md bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 font-mono text-xs text-text-primary dark:text-white select-all break-all">
                    {totpSetup.secret}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(totpSetup.secret);
                      toast.success("Secret key copied.");
                    }}
                    className="p-1.5 rounded-md border border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500 transition-colors shrink-0"
                    title="Copy secret key"
                  >
                    <Copy size={14} />
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-gray-100 dark:border-gray-700/60">
            <Input
              id="totp-confirm-code"
              label="6-Digit Verification Code"
              type="text"
              inputMode="numeric"
              maxLength={6}
              autoFocus
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="000000"
              className="py-2.5 text-center tracking-[0.35em] text-base font-mono font-semibold"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-gray-100 dark:border-gray-700/60">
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
              disabled={isLoading || otp.length !== 6}
            >
              Verify & Activate
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
};

export default TotpSetupModal;
