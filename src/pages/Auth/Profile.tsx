import React, { useState, useMemo, useEffect } from "react";
import { useAuth } from "../../context/AuthContext";
import {
  changePasswordApi,
  getCurrentUserInformationApi,
} from "../../api/userApi/userApi";
import {
  toggle2FAApi,
  setupTOTPApi,
  confirmTOTPApi,
  type TotpSetupResponse,
} from "../../api/loginAPi/login";
import { type UserCreationData } from "../../api/settingApi/userCreationApi/userCreationApi";
import { formatDateTime } from "../../helper/dateFormatter";
import { toast } from "react-toastify";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  KeyRound,
  Eye,
  EyeOff,
  Home,
  User,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Mail,
} from "lucide-react";
import Input from "../../components/ui/Input";
import Button from "../../components/ui/Button";
import Tabs from "../../components/ui/Tabs";
import { StatusBadge } from "../../components/ui/StatusBadge";
import TwoFactorPasswordModal, {
  type TwoFactorAction,
} from "../../components/modals/Auth/TwoFactorPasswordModal";
import AuthenticatorSetupModal from "../../components/modals/Auth/AuthenticatorSetupModal";
import PasswordStrength, {
  PasswordMatchIndicator,
  validatePassword,
  isPasswordValid,
} from "../../components/ui/PasswordStrength";

type UserRecord = Partial<UserCreationData> & Record<string, any>;
type ProfileTab = "details" | "password";

const KNOWN_DISPLAYED_KEYS = new Set([
  "id",
  "user_id",
  "username",
  "name",
  "first_name",
  "last_name",
  "full_name",
  "email",
  "phone",
  "userType",
  "role",
  "date_joined",
  "createdAt",
  "created_at",
  "updatedAt",
  "updated_at",
  "last_login",
  "is_active",
  "isDeleted",
  "is_deleted",
  "status",
  "twoFactorEnabled",
  "twoFactorMethod",
  "isLocked",
]);

const SENSITIVE_OR_INTERNAL_KEYS = new Set([
  "password",
  "confirm_password",
  "oldPassword",
  "newPassword",
  "access",
  "refresh",
  "token",
  "token_type",
  "jti",
  "exp",
  "iat",
]);

const formatFieldLabel = (key: string): string =>
  key
    .replace(/_/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\b\w/g, (char) => char.toUpperCase());

const formatDetailValue = (key: string, value: unknown): string => {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "string" && /(date|time|at|login|joined)/i.test(key)) {
    const formatted = formatDateTime(value);
    if (formatted !== "-") return formatted;
  }
  if (typeof value === "object") {
    return Array.isArray(value)
      ? value.join(", ") || "—"
      : JSON.stringify(value);
  }
  return String(value);
};

interface DetailFieldProps {
  label: string;
  value: React.ReactNode;
  title?: string;
}

const DetailField: React.FC<DetailFieldProps> = ({ label, value, title }) => (
  <div className="pb-3 border-b border-gray-100 dark:border-gray-700/50">
    <dt className="text-xs font-medium text-text-secondary dark:text-gray-400">
      {label}
    </dt>
    <dd
      className="mt-1 text-sm font-medium text-text-primary dark:text-white truncate"
      title={title || (typeof value === "string" ? value : undefined)}
    >
      {value}
    </dd>
  </div>
);

const Profile: React.FC = () => {
  const { payload, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [activeTab, setActiveTab] = useState<ProfileTab>(() =>
    location.pathname.includes("change-password") ? "password" : "details",
  );
  const [twoFactorEnabled, setTwoFactorEnabled] = useState<boolean>(() => {
    try {
      const stored = JSON.parse(localStorage.getItem("user") || "{}");
      return Boolean(stored?.twoFactorEnabled);
    } catch {
      return false;
    }
  });
  const [twoFactorMethod, setTwoFactorMethod] = useState<"EMAIL" | "TOTP">(() => {
    try {
      const stored = JSON.parse(localStorage.getItem("user") || "{}");
      return stored?.twoFactorMethod === "TOTP" ? "TOTP" : "EMAIL";
    } catch {
      return "EMAIL";
    }
  });
  const [twoFactorAction, setTwoFactorAction] = useState<TwoFactorAction>(null);
  const [twoFactorLoading, setTwoFactorLoading] = useState(false);
  const [totpSetup, setTotpSetup] = useState<TotpSetupResponse | null>(null);
  const [totpConfirmLoading, setTotpConfirmLoading] = useState(false);

  useEffect(() => {
    if (location.pathname.includes("change-password")) {
      setActiveTab("password");
    }
  }, [location.pathname]);

  const [fetchedUser, setFetchedUser] = useState<UserRecord | null>(null);
  const [loading, setLoading] = useState(false);

  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showOld, setShowOld] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const storedUser = useMemo<UserRecord | null>(() => {
    try {
      const raw = localStorage.getItem("user");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, [payload]);

  useEffect(() => {
    let isMounted = true;

    getCurrentUserInformationApi()
      .then((freshUser) => {
        if (!isMounted || !freshUser) return;
        setFetchedUser(freshUser);
        if (typeof freshUser.twoFactorEnabled === "boolean") {
          setTwoFactorEnabled(freshUser.twoFactorEnabled);
        }
        if (freshUser.twoFactorMethod) {
          setTwoFactorMethod(
            freshUser.twoFactorMethod === "TOTP" ? "TOTP" : "EMAIL",
          );
        }
        try {
          const stored = JSON.parse(localStorage.getItem("user") || "{}");
          localStorage.setItem(
            "user",
            JSON.stringify({ ...stored, ...freshUser }),
          );
        } catch {
          // ignore localStorage write errors
        }
      })
      .catch(() => {
        // Fallback silently to localStorage and JWT payload details
      });

    return () => {
      isMounted = false;
    };
  }, [payload?.user_id]);

  const userDetails = useMemo(() => {
    const merged: UserRecord = {
      ...(storedUser || {}),
      ...(fetchedUser || {}),
    };

    const userId = merged.id ?? merged.user_id ?? payload?.user_id;
    const username =
      payload?.username || merged.username || merged.name || "—";
    const fullName =
      merged.name && merged.name !== username
        ? merged.name
        : [merged.first_name, merged.last_name].filter(Boolean).join(" ") ||
          null;
    const email = merged.email || "—";
    const phone = merged.phone || "—";
    const userType =
      payload?.userType || merged.userType || merged.role || "—";
    const dateJoined =
      merged.date_joined || merged.createdAt || merged.created_at;
    const updatedAt = merged.updatedAt || merged.updated_at;
    const lastLogin = merged.last_login;

    const extraFields = Object.entries(merged)
      .filter(
        ([key, value]) =>
          !KNOWN_DISPLAYED_KEYS.has(key) &&
          !SENSITIVE_OR_INTERNAL_KEYS.has(key) &&
          value !== null &&
          value !== undefined &&
          value !== "",
      )
      .map(([key, value]) => ({
        key,
        label: formatFieldLabel(key),
        value: formatDetailValue(key, value),
      }));

    const formatOptionalDate = (val: unknown) => {
      if (!val) return null;
      const formatted = formatDateTime(val as any);
      return formatted === "-" ? null : formatted;
    };

    return {
      userId: userId ?? "—",
      username,
      firstName: (merged.first_name || payload?.first_name || "") as string,
      lastName: (merged.last_name || payload?.last_name || "") as string,
      fullName,
      email,
      phone,
      userType,
      dateJoined: formatOptionalDate(dateJoined),
      updatedAt: formatOptionalDate(updatedAt),
      lastLogin: formatOptionalDate(lastLogin),
      extraFields,
    };
  }, [storedUser, fetchedUser, payload]);

  const initials = useMemo(() => {
    const source =
      userDetails.fullName || userDetails.username || userDetails.userType || "U";
    const parts = String(source).trim().split(/\s+/);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return String(source).slice(0, 2).toUpperCase();
  }, [userDetails]);

  const passwordCriteria = useMemo(
    () => validatePassword(newPassword),
    [newPassword],
  );

  const handleResetPasswordForm = () => {
    setOldPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setShowOld(false);
    setShowNew(false);
    setShowConfirm(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!oldPassword) {
      toast.error("Current password is required.");
      return;
    }

    if (!newPassword) {
      toast.error("New password is required.");
      return;
    }

    if (!isPasswordValid(newPassword)) {
      toast.error("Password does not meet all security criteria.");
      return;
    }

    if (newPassword !== confirmPassword) {
      toast.error("New passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      await changePasswordApi({
        oldPassword,
        newPassword,
      });

      toast.success("Password changed successfully! Please log in again.");
      logout();
      navigate("/login");
    } catch (error: any) {
      console.error("Change password error:", error);
      const errorMessage =
        error.response?.data?.detail ||
        "Failed to change password. Please check your old password.";
      toast.error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const syncStored2FA = (enabled: boolean, method: "EMAIL" | "TOTP") => {
    setTwoFactorEnabled(enabled);
    setTwoFactorMethod(method);
    try {
      const stored = JSON.parse(localStorage.getItem("user") || "{}");
      localStorage.setItem(
        "user",
        JSON.stringify({
          ...stored,
          twoFactorEnabled: enabled,
          twoFactorMethod: method,
        }),
      );
    } catch {
      // ignore localStorage parse error
    }
  };

  const handleToggleEmail2FA = async (targetEnabled: boolean, password: string) => {
    setTwoFactorLoading(true);
    try {
      const res = await toggle2FAApi(targetEnabled, password);
      const nextEnabled = Boolean(res?.twoFactorEnabled ?? targetEnabled);
      syncStored2FA(nextEnabled, "EMAIL");
      setTwoFactorAction(null);
      setTotpSetup(null);
      toast.success(
        res?.detail ||
          (nextEnabled
            ? "Email OTP 2-step verification enabled."
            : "2-step verification disabled."),
      );
    } catch (error: any) {
      toast.error(
        error?.response?.data?.detail ||
          "Failed to update 2-step verification.",
      );
    } finally {
      setTwoFactorLoading(false);
    }
  };

  const handleStartTotpSetup = async (password: string) => {
    setTwoFactorLoading(true);
    try {
      const res = await setupTOTPApi(password);
      setTotpSetup(res);
      setTwoFactorAction(null);
    } catch (error: any) {
      toast.error(
        error?.response?.data?.detail || "Failed to initialize Authenticator setup.",
      );
    } finally {
      setTwoFactorLoading(false);
    }
  };

  const handleConfirmTotp = async (otp: string) => {
    setTotpConfirmLoading(true);
    try {
      const res = await confirmTOTPApi(otp);
      syncStored2FA(true, "TOTP");
      setTotpSetup(null);
      toast.success(res?.detail || "Authenticator App 2-step verification enabled.");
    } catch (error: any) {
      toast.error(
        error?.response?.data?.detail || "Invalid 6-digit code. Please try again.",
      );
    } finally {
      setTotpConfirmLoading(false);
    }
  };

  const toggleIcon = (
    isVisible: boolean,
    setVisible: (val: boolean) => void,
    label: string,
  ) => (
    <button
      type="button"
      onClick={() => setVisible(!isVisible)}
      aria-label={label}
      className="flex items-center justify-center text-gray-400 hover:text-gray-600 dark:text-gray-400 dark:hover:text-gray-200 transition-colors"
    >
      {isVisible ? <EyeOff size={16} /> : <Eye size={16} />}
    </button>
  );

  return (
    <div className="container mx-auto">
      {/* Page Header */}
      <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-text-primary dark:text-white">
            User Profile
          </h1>
          <p className="text-xs text-text-secondary dark:text-gray-400 mt-0.5">
            View your account details and update your password.
          </p>
        </div>
        <div className="flex items-center space-x-2 text-sm text-text-secondary">
          <Home size={16} className="text-gray-400" />
          <NavLink to="/dashboard" className="text-gray-400 hover:text-primary">
            Home
          </NavLink>
          <span>/</span>
          <span className="text-text-primary dark:text-white font-medium">
            Profile
          </span>
        </div>
      </div>

      {/* Single Unified Profile Card */}
      <div className="w-full bg-white dark:bg-gray-800 rounded-xl shadow-card border border-gray-200/70 dark:border-gray-700/60 overflow-hidden">
        {/* Compact Identity Header */}
        <div className="px-6 py-5 bg-gray-50/70 dark:bg-gray-900/40 border-b border-gray-200/70 dark:border-gray-700/60 flex items-center gap-4">
          <div className="h-12 w-12 rounded-xl bg-primary text-white flex items-center justify-center text-base font-bold shadow-sm shrink-0">
            {initials}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-base font-semibold text-text-primary dark:text-white truncate">
                {userDetails.fullName || userDetails.username}
              </h2>
              {userDetails.userType !== "—" && (
                <span className="rounded-md bg-primary-light dark:bg-gray-700 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary dark:text-gray-200">
                  {userDetails.userType}
                </span>
              )}
            </div>
            {userDetails.email !== "—" && (
              <p className="text-xs text-text-secondary dark:text-gray-400 mt-0.5 truncate">
                {userDetails.email}
              </p>
            )}
          </div>
        </div>

        {/* Navigation Tabs */}
        <Tabs<ProfileTab>
          variant="line"
          tabs={[
            {
              id: "details",
              label: "Account Details",
              icon: <User size={15} />,
            },
            {
              id: "password",
              label: "Change Password",
              icon: <KeyRound size={15} />,
            },
          ]}
          activeTab={activeTab}
          onChange={setActiveTab}
        />

        {/* Tab Content */}
        <div className="p-6">
          {activeTab === "details" && (
            <div className="space-y-6">
              <div>
                <h3 className="text-sm font-semibold text-text-primary dark:text-white mb-4">
                  User Information
                </h3>
                <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-4">
                  <DetailField label="User ID" value={String(userDetails.userId)} />
                  <DetailField label="Username" value={userDetails.username} />
                  <DetailField label="Email Address" value={userDetails.email} />
                  <DetailField label="First Name" value={userDetails.firstName || "—"} />
                  <DetailField label="Last Name" value={userDetails.lastName || "—"} />
                  {userDetails.fullName && (
                    <DetailField label="Full Name" value={userDetails.fullName} />
                  )}
                  <DetailField label="Phone Number" value={userDetails.phone} />
                  <DetailField
                    label="User Type"
                    value={
                      userDetails.userType !== "—" ? (
                        <span className="inline-flex items-center rounded-md bg-primary-light dark:bg-gray-700 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-primary dark:text-gray-200">
                          {userDetails.userType}
                        </span>
                      ) : (
                        "—"
                      )
                    }
                    title={userDetails.userType}
                  />
                  {userDetails.dateJoined && (
                    <DetailField label="Date Joined" value={userDetails.dateJoined} />
                  )}
                  {userDetails.updatedAt && (
                    <DetailField label="Last Updated" value={userDetails.updatedAt} />
                  )}
                  {userDetails.lastLogin && (
                    <DetailField label="Last Login" value={userDetails.lastLogin} />
                  )}
                </dl>
              </div>

              {userDetails.extraFields.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-text-primary dark:text-white mb-4">
                    Additional Details
                  </h3>
                  <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-4">
                    {userDetails.extraFields.map((field) => (
                      <DetailField
                        key={field.key}
                        label={field.label}
                        value={field.value}
                      />
                    ))}
                  </dl>
                </div>
              )}

              {/* Two-Step Verification (Email OTP & Authenticator App) */}
              <div className="pt-5 border-t border-gray-100 dark:border-gray-700/60">
                <div className="flex items-center justify-between gap-3 flex-wrap mb-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck size={16} className="text-primary shrink-0" />
                    <h3 className="text-sm font-semibold text-text-primary dark:text-white">
                      Two-Step Verification (2FA)
                    </h3>
                  </div>
                  <StatusBadge
                    status={twoFactorEnabled ? "ACTIVE" : "IDLE"}
                    customText={
                      twoFactorEnabled
                        ? twoFactorMethod === "TOTP"
                          ? "Enabled — Authenticator App"
                          : "Enabled — Email OTP"
                        : "Disabled"
                    }
                  />
                </div>
                <p className="text-xs text-text-secondary dark:text-gray-400 mb-4 leading-relaxed">
                  Secure your account using an{" "}
                  <span className="font-medium text-text-primary dark:text-gray-200">
                    Authenticator App
                  </span>{" "}
                  (recommended) or{" "}
                  <span className="font-medium text-text-primary dark:text-gray-200">
                    Email OTP
                  </span>{" "}
                  {userDetails.email !== "—"
                    ? `sent to ${userDetails.email}.`
                    : "(requires an email address)."}
                </p>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant={
                      twoFactorEnabled && twoFactorMethod === "TOTP"
                        ? "primary"
                        : "secondary"
                    }
                    leftIcon={<Smartphone size={15} />}
                    onClick={() => setTwoFactorAction("totp")}
                  >
                    {twoFactorEnabled && twoFactorMethod === "TOTP"
                      ? "Re-configure Authenticator App"
                      : "Setup Authenticator App"}
                  </Button>
                  <Button
                    type="button"
                    variant={
                      twoFactorEnabled && twoFactorMethod === "EMAIL"
                        ? "primary"
                        : "secondary"
                    }
                    leftIcon={<Mail size={15} />}
                    disabled={userDetails.email === "—"}
                    onClick={() => setTwoFactorAction("enable_email")}
                  >
                    {twoFactorEnabled && twoFactorMethod === "EMAIL"
                      ? "Email OTP Active"
                      : "Use Email OTP"}
                  </Button>
                  {twoFactorEnabled && (
                    <Button
                      type="button"
                      variant="danger"
                      className="sm:ml-auto"
                      onClick={() => setTwoFactorAction("disable")}
                    >
                      Disable 2FA
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === "password" && (
            <form className="space-y-4 w-full" onSubmit={handleSubmit} noValidate>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Input
                  id="change-password-current"
                  label="Current Password"
                  type={showOld ? "text" : "password"}
                  value={oldPassword}
                  onChange={(e) => setOldPassword(e.target.value)}
                  placeholder="Enter your current password"
                  autoComplete="current-password"
                  required
                  rightIcon={toggleIcon(
                    showOld,
                    setShowOld,
                    showOld ? "Hide current password" : "Show current password",
                  )}
                />

                <Input
                  id="change-password-new"
                  label="New Password"
                  type={showNew ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  autoComplete="new-password"
                  required
                  rightIcon={toggleIcon(
                    showNew,
                    setShowNew,
                    showNew ? "Hide new password" : "Show new password",
                  )}
                />

                <div>
                  <Input
                    id="change-password-confirm"
                    label="Confirm New Password"
                    type={showConfirm ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm new password"
                    autoComplete="new-password"
                    required
                    rightIcon={toggleIcon(
                      showConfirm,
                      setShowConfirm,
                      showConfirm
                        ? "Hide confirm password"
                        : "Show confirm password",
                    )}
                  />
                  <PasswordMatchIndicator
                    password={newPassword}
                    confirmPassword={confirmPassword}
                  />
                </div>
              </div>

              <PasswordStrength
                criteria={passwordCriteria}
                passwordLength={newPassword.length}
              />

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100 dark:border-gray-700/60">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleResetPasswordForm}
                  leftIcon={<RotateCcw size={15} />}
                  disabled={!oldPassword && !newPassword && !confirmPassword}
                >
                  Reset
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  isLoading={loading}
                  leftIcon={<KeyRound size={15} />}
                >
                  {loading ? "Updating..." : "Update Password"}
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
      <TwoFactorPasswordModal
        action={twoFactorAction}
        isLoading={twoFactorLoading}
        onClose={() => setTwoFactorAction(null)}
        onConfirm={(password) => {
          if (twoFactorAction === "totp") {
            handleStartTotpSetup(password);
          } else if (twoFactorAction === "enable_email") {
            handleToggleEmail2FA(true, password);
          } else if (twoFactorAction === "disable") {
            handleToggleEmail2FA(false, password);
          }
        }}
      />

      <AuthenticatorSetupModal
        totpSetup={totpSetup}
        isLoading={totpConfirmLoading}
        onClose={() => setTotpSetup(null)}
        onConfirm={handleConfirmTotp}
      />
    </div>
  );
};

export default Profile;
