import React, { useState, useMemo } from "react";
import { useAuth } from "../../context/AuthContext";
import { changePasswordApi } from "../../api/userApi/userApi";
import { toast } from "react-toastify";
import { NavLink, useNavigate } from "react-router-dom";
import { KeyRound, Eye, EyeOff, Home, User, Mail, Phone, Shield } from "lucide-react";
import Input from "../../components/ui/Input";
import Button from "../../components/ui/Button";
import PasswordStrength, {
  PasswordMatchIndicator,
  validatePassword,
  isPasswordValid,
} from "../../components/ui/PasswordStrength";

const ChangePassword = () => {
  const { payload, logout } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);

  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showOld, setShowOld] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const currentUserInfo = useMemo(() => {
    let storedUser: {
      username?: string;
      email?: string;
      phone?: string;
      userType?: string;
      name?: string;
    } | null = null;
    try {
      const raw = localStorage.getItem("user");
      storedUser = raw ? JSON.parse(raw) : null;
    } catch {
      storedUser = null;
    }

    return {
      username:
        payload?.username || storedUser?.username || storedUser?.name || "-",
      email: storedUser?.email || "-",
      phone: storedUser?.phone || "-",
      userType: payload?.userType || storedUser?.userType || "-",
    };
  }, [payload]);

  const passwordCriteria = useMemo(
    () => validatePassword(newPassword),
    [newPassword],
  );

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

  const toggleIcon = (
    isVisible: boolean,
    setVisible: (val: boolean) => void,
    label: string,
  ) => (
    <button
      type="button"
      onClick={() => setVisible(!isVisible)}
      aria-label={label}
      className="flex items-center justify-center text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 transition-colors"
    >
      {isVisible ? <EyeOff size={16} /> : <Eye size={16} />}
    </button>
  );

  return (
    <div className="container mx-auto">
      <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-text-primary dark:text-white">
            Change Password
          </h1>
          <p className="text-xs text-text-secondary dark:text-gray-400 mt-0.5">
            Update your account password to keep your account secure.
          </p>
        </div>
        <div className="flex items-center space-x-2 text-sm text-text-secondary">
          <Home size={16} className="text-gray-400" />
          <NavLink to="/dashboard" className="text-gray-400 hover:text-primary">
            Home
          </NavLink>
          <span>/</span>
          <span className="text-text-primary dark:text-white font-medium">
            Change Password
          </span>
        </div>
      </div>

      <div className="space-y-5">
        {/* User Profile Details Box */}
        <div className="w-full bg-white dark:bg-gray-800 rounded-xl shadow-card border border-gray-200/80 dark:border-gray-700/60 p-5">
          <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
            <legend className="text-sm font-semibold text-primary px-2">
              User Profile
            </legend>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="flex items-center gap-3 rounded-lg border border-gray-100 dark:border-gray-700/60 bg-gray-50/70 dark:bg-gray-900/40 px-3.5 py-2.5">
                <div className="h-8 w-8 rounded-full bg-primary-light dark:bg-gray-700 flex items-center justify-center text-primary dark:text-gray-200 shrink-0">
                  <User size={15} />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-text-secondary dark:text-gray-400">
                    Username
                  </p>
                  <p className="text-sm font-semibold text-text-primary dark:text-white truncate">
                    {currentUserInfo.username}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-lg border border-gray-100 dark:border-gray-700/60 bg-gray-50/70 dark:bg-gray-900/40 px-3.5 py-2.5">
                <div className="h-8 w-8 rounded-full bg-primary-light dark:bg-gray-700 flex items-center justify-center text-primary dark:text-gray-200 shrink-0">
                  <Mail size={15} />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-text-secondary dark:text-gray-400">
                    Email Address
                  </p>
                  <p className="text-sm font-medium text-text-primary dark:text-white truncate">
                    {currentUserInfo.email}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-lg border border-gray-100 dark:border-gray-700/60 bg-gray-50/70 dark:bg-gray-900/40 px-3.5 py-2.5">
                <div className="h-8 w-8 rounded-full bg-primary-light dark:bg-gray-700 flex items-center justify-center text-primary dark:text-gray-200 shrink-0">
                  <Phone size={15} />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-text-secondary dark:text-gray-400">
                    Phone Number
                  </p>
                  <p className="text-sm font-medium text-text-primary dark:text-white truncate">
                    {currentUserInfo.phone}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-lg border border-gray-100 dark:border-gray-700/60 bg-gray-50/70 dark:bg-gray-900/40 px-3.5 py-2.5">
                <div className="h-8 w-8 rounded-full bg-primary-light dark:bg-gray-700 flex items-center justify-center text-primary dark:text-gray-200 shrink-0">
                  <Shield size={15} />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-text-secondary dark:text-gray-400">
                    User Type
                  </p>
                  <span className="inline-block mt-0.5 rounded-full bg-primary-light dark:bg-gray-700 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-primary dark:text-gray-200">
                    {currentUserInfo.userType}
                  </span>
                </div>
              </div>
            </div>
          </fieldset>
        </div>

        {/* Change Password Form Box */}
        <div className="w-full bg-white dark:bg-gray-800 rounded-xl shadow-card border border-gray-200/80 dark:border-gray-700/60 p-5">
          <form className="space-y-4" onSubmit={handleSubmit} noValidate>
            <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
              <legend className="text-sm font-semibold text-primary px-2">
                Security & Password
              </legend>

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
                  placeholder="Enter your new password"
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
                    placeholder="Confirm your new password"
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
            </fieldset>

            <div className="flex justify-end space-x-3 pt-3 border-t border-gray-100 dark:border-gray-700">
              <Button
                type="button"
                variant="secondary"
                onClick={() => navigate(-1)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                isLoading={loading}
                leftIcon={<KeyRound size={16} />}
              >
                {loading ? "Saving..." : "Save Password"}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default ChangePassword;
