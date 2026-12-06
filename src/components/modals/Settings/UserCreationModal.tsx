import React, { useState, useEffect, useMemo } from "react";
import { toast } from "react-toastify";
import { Eye, EyeOff } from "lucide-react";
import Modal from "../../ui/Modal";
import Input from "../../ui/Input";
import Select from "../../ui/Select";
import Button from "../../ui/Button";
import PasswordStrength, {
  PasswordMatchIndicator,
  validatePassword,
  isPasswordValid,
} from "../../ui/PasswordStrength";
import {
  createUserApi,
  updateUserApi,
  type UserCreationData,
} from "../../../api/settingApi/userCreationApi/userCreationApi";

interface UserCreationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  moduleName: string;
  editingUser: UserCreationData | null;
  isViewMode?: boolean;
}

const userTypeOptions = [
  { value: "ADMIN", label: "ADMIN" },
  { value: "SALES", label: "SALES" },
  { value: "SUPPORT", label: "SUPPORT" },
  { value: "NOC", label: "NOC" },
  { value: "RATE", label: "RATE" },
  { value: "FINANCE", label: "FINANCE" },
  { value: "ACCOUNT_MANAGER", label: "ACCOUNT MANAGER" },
];

export const UserCreationModal: React.FC<UserCreationModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  moduleName,
  editingUser,
  isViewMode = false,
}) => {
  const [formData, setFormData] = useState<UserCreationData>({
    username: "",
    email: "",
    phone: "",
    password: "",
    confirm_password: "",
    userType: "ADMIN",
    twoFactorEnabled: false,
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const passwordCriteria = useMemo(
    () => validatePassword(formData.password || ""),
    [formData.password],
  );

  useEffect(() => {
    if (isOpen) {
      setShowPassword(false);
      setShowConfirmPassword(false);
      if (editingUser) {
        setFormData({
          username: editingUser.username || "",
          email: editingUser.email || "",
          phone: editingUser.phone || "",
          password: "",
          confirm_password: "",
          userType: editingUser.userType || "ADMIN",
          twoFactorEnabled: Boolean(editingUser.twoFactorEnabled),
        });
      } else {
        setFormData({
          username: "",
          email: "",
          phone: "",
          password: "",
          confirm_password: "",
          userType: "ADMIN",
          twoFactorEnabled: false,
        });
      }
    }
  }, [isOpen, editingUser]);

  const handleFieldChange = (field: keyof UserCreationData, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSelectChange = (name: keyof UserCreationData, value: string) => {
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isViewMode) return;

    if (!formData.username.trim()) {
      toast.error("Username is required.");
      return;
    }
    if (!formData.email.trim()) {
      toast.error("Email is required.");
      return;
    }

    if (!editingUser) {
      if (!formData.password) {
        toast.error("Password is required.");
        return;
      }
      if (!isPasswordValid(formData.password)) {
        toast.error("Password does not meet all security criteria.");
        return;
      }
      if (formData.password !== formData.confirm_password) {
        toast.error("Passwords do not match.");
        return;
      }
    } else if (formData.password || formData.confirm_password) {
      if (!formData.password) {
        toast.error("Please enter the new password.");
        return;
      }
      if (!isPasswordValid(formData.password)) {
        toast.error("Password does not meet all security criteria.");
        return;
      }
      if (formData.password !== formData.confirm_password) {
        toast.error("Passwords do not match.");
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const payload: any = {
        username: formData.username,
        email: formData.email,
        phone: formData.phone || "",
        userType: formData.userType,
        twoFactorEnabled: Boolean(formData.twoFactorEnabled),
      };

      if (!editingUser) {
        payload.password = formData.password;
        payload.confirm_password = formData.confirm_password;
      } else if (formData.password) {
        payload.password = formData.password;
        payload.confirm_password = formData.confirm_password;
      }

      if (editingUser?.id) {
        await updateUserApi(editingUser.id, payload, moduleName);
        toast.success("User updated successfully!");
      } else {
        await createUserApi(payload, moduleName);
        toast.success("User created successfully!");
      }
      onSuccess();
      onClose();
    } catch (error: any) {
      console.error("Failed to save user:", error);
      const serverError = error.response?.data;
      if (serverError && typeof serverError === "object") {
        Object.entries(serverError).forEach(([key, msgs]) => {
          const msgText = Array.isArray(msgs) ? msgs.join(", ") : String(msgs);
          toast.error(`${key}: ${msgText}`);
        });
      } else {
        toast.error(error.response?.data?.message || "Failed to save user.");
      }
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
          ? "View User"
          : editingUser
          ? "Edit User"
          : "Add New User"
      }
      className="max-w-3xl"
    >
      <form
        onSubmit={handleSubmit}
        className="space-y-5 px-1"
        autoComplete="off"
        noValidate
      >
        <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
          <legend className="text-sm font-semibold text-primary px-2">
            Account Information
          </legend>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              id="user-creation-username"
              label="Username"
              name="user_creation_username"
              value={formData.username}
              onChange={(e) => handleFieldChange("username", e.target.value)}
              placeholder="e.g. john_doe"
              autoComplete="new-password"
              data-lpignore="true"
              data-1p-ignore="true"
              required
              disabled={isViewMode}
            />
            <Input
              id="user-creation-email"
              label="Email Address"
              name="user_creation_email"
              type="email"
              value={formData.email}
              onChange={(e) => handleFieldChange("email", e.target.value)}
              placeholder="user@example.com"
              autoComplete="new-password"
              data-lpignore="true"
              data-1p-ignore="true"
              required
              disabled={isViewMode}
            />
            <Input
              id="user-creation-phone"
              label="Phone Number"
              name="user_creation_phone"
              type="tel"
              value={formData.phone || ""}
              onChange={(e) => handleFieldChange("phone", e.target.value)}
              placeholder="e.g. 98xxxxxxxx"
              autoComplete="off"
              disabled={isViewMode}
            />
            <Select
              label="User Type"
              value={formData.userType}
              onChange={(val) => handleSelectChange("userType", val)}
              options={userTypeOptions}
              disabled={isViewMode}
            />
          </div>
        </fieldset>

        {!isViewMode && (
          <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
            <legend className="text-sm font-semibold text-primary px-2">
              {editingUser ? "Change Password (Optional)" : "Security & Password"}
            </legend>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                id="user-creation-password"
                label="Password"
                name="user_creation_password"
                type={showPassword ? "text" : "password"}
                value={formData.password || ""}
                onChange={(e) => handleFieldChange("password", e.target.value)}
                placeholder={editingUser ? "Leave blank to keep current" : "Enter password"}
                autoComplete="new-password"
                data-lpignore="true"
                data-1p-ignore="true"
                required={!editingUser}
                rightIcon={
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="flex items-center justify-center text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                }
              />
              <div>
                <Input
                  id="user-creation-confirm-password"
                  label="Confirm Password"
                  name="user_creation_confirm_password"
                  type={showConfirmPassword ? "text" : "password"}
                  value={formData.confirm_password || ""}
                  onChange={(e) =>
                    handleFieldChange("confirm_password", e.target.value)
                  }
                  placeholder="Confirm password"
                  autoComplete="new-password"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  required={!editingUser}
                  rightIcon={
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="flex items-center justify-center text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                    >
                      {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  }
                />
                <PasswordMatchIndicator
                  password={formData.password || ""}
                  confirmPassword={formData.confirm_password || ""}
                />
              </div>
            </div>
            <PasswordStrength
              criteria={passwordCriteria}
              passwordLength={(formData.password || "").length}
            />
          </fieldset>
        )}

        <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
          <legend className="text-sm font-semibold text-primary px-2">
            Security
          </legend>
          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-sm font-medium text-text-primary dark:text-white">
                  Two-Step Verification (2FA)
                </p>
                {editingUser && (
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                      formData.twoFactorEnabled
                        ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                        : "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300"
                    }`}
                  >
                    {formData.twoFactorEnabled
                      ? editingUser.twoFactorMethod === "TOTP"
                        ? "Authenticator App"
                        : "Email OTP"
                      : "Disabled"}
                  </span>
                )}
              </div>
              <p className="text-xs text-text-secondary dark:text-gray-400 mt-0.5">
                {!formData.email.trim()
                  ? "Enter a valid email address above before enabling 2-step verification."
                  : formData.twoFactorEnabled && editingUser?.twoFactorMethod === "TOTP"
                  ? "User currently signs in with an Authenticator App. Uncheck and save to disable/reset 2FA if they lost their phone."
                  : "Enables Email OTP on login. Users can also set up an Authenticator App from their Profile."}
              </p>
            </div>
            <input
              type="checkbox"
              checked={Boolean(formData.twoFactorEnabled)}
              disabled={isViewMode || !formData.email.trim()}
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  twoFactorEnabled: e.target.checked,
                }))
              }
              className="h-4 w-4 accent-primary rounded cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
            />
          </label>
        </fieldset>

        <div className="flex justify-end space-x-3 pt-4 border-t border-gray-100 dark:border-gray-700">
          <Button type="button" variant="secondary" onClick={onClose}>
            {isViewMode ? "Close" : "Cancel"}
          </Button>
          {!isViewMode && (
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {isSubmitting
                ? "Saving..."
                : editingUser
                ? "Update User"
                : "Create User"}
            </Button>
          )}
        </div>
      </form>
    </Modal>
  );
};