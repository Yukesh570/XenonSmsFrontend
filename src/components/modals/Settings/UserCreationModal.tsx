import React, { useState, useEffect, useMemo } from "react";
import { toast } from "react-toastify";
import { Eye, EyeOff } from "lucide-react";
import Modal from "../../ui/Modal";
import Input from "../../ui/Input";
import Select from "../../ui/Select";
import DatePicker from "../../ui/DatePicker";
import Button from "../../ui/Button";
import { StatusBadge } from "../../ui/StatusBadge";
import ToggleSwitch from "../../ui/ToggleSwitch";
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

const statusOptions = [
  { value: "ACTIVE", label: "Active" },
  { value: "INACTIVE", label: "Inactive" },
];

const deactivationReasonOptions = [
  { value: "RESIGNED", label: "Resigned" },
  { value: "TERMINATED", label: "Terminated" },
  { value: "LONG_LEAVE", label: "Long Leave" },
  { value: "OTHER", label: "Other" },
];

const NAME_REGEX = /^[\p{L}\s\-'.]+$/u;
const MAX_NAME_LENGTH = 50;

export const UserCreationModal: React.FC<UserCreationModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  moduleName,
  editingUser,
  isViewMode = false,
}) => {
  const [formData, setFormData] = useState<UserCreationData>({
    first_name: "",
    last_name: "",
    username: "",
    email: "",
    phone: "",
    password: "",
    confirm_password: "",
    userType: "ADMIN",
    is_active: true,
    deactivationReason: "RESIGNED",
    lastWorkingDate: "",
    deactivationRemarks: "",
    twoFactorEnabled: false,
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isDeactivateModalOpen, setIsDeactivateModalOpen] = useState(false);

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
          first_name: editingUser.first_name || "",
          last_name: editingUser.last_name || "",
          username: editingUser.username || "",
          email: editingUser.email || "",
          phone: editingUser.phone || "",
          password: "",
          confirm_password: "",
          userType: editingUser.userType || "ADMIN",
          is_active: editingUser.is_active !== false && !editingUser.isDeleted,
          deactivationReason: editingUser.deactivationReason || "RESIGNED",
          lastWorkingDate: editingUser.lastWorkingDate || "",
          deactivationRemarks: editingUser.deactivationRemarks || "",
          twoFactorEnabled: Boolean(editingUser.twoFactorEnabled),
        });
      } else {
        setFormData({
          first_name: "",
          last_name: "",
          username: "",
          email: "",
          phone: "",
          password: "",
          confirm_password: "",
          userType: "ADMIN",
          is_active: true,
          deactivationReason: "RESIGNED",
          lastWorkingDate: "",
          deactivationRemarks: "",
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

    const trimmedFirstName = (formData.first_name || "").trim();
    const trimmedLastName = (formData.last_name || "").trim();

    if (!trimmedFirstName) {
      toast.error("First Name is required.");
      return;
    }
    if (trimmedFirstName.length > MAX_NAME_LENGTH) {
      toast.error(`First Name must be at most ${MAX_NAME_LENGTH} characters.`);
      return;
    }
    if (!NAME_REGEX.test(trimmedFirstName)) {
      toast.error(
        "First Name may only contain letters, spaces, hyphens, apostrophes, and dots.",
      );
      return;
    }

    if (!trimmedLastName) {
      toast.error("Last Name is required.");
      return;
    }
    if (trimmedLastName.length > MAX_NAME_LENGTH) {
      toast.error(`Last Name must be at most ${MAX_NAME_LENGTH} characters.`);
      return;
    }
    if (!NAME_REGEX.test(trimmedLastName)) {
      toast.error(
        "Last Name may only contain letters, spaces, hyphens, apostrophes, and dots.",
      );
      return;
    }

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
        first_name: trimmedFirstName,
        last_name: trimmedLastName,
        username: formData.username,
        email: formData.email,
        phone: formData.phone || "",
        userType: formData.userType,
        is_active: formData.is_active ?? true,
        ...(formData.is_active === false
          ? {
              deactivationReason: formData.deactivationReason || "RESIGNED",
              lastWorkingDate: formData.lastWorkingDate || "",
              deactivationRemarks: (formData.deactivationRemarks || "").trim(),
            }
          : {}),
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
    <>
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
              id="user-creation-first-name"
              label="First Name"
              name="user_creation_first_name"
              value={formData.first_name}
              onChange={(e) => handleFieldChange("first_name", e.target.value)}
              placeholder="e.g. Alex"
              maxLength={MAX_NAME_LENGTH}
              required
              disabled={isViewMode}
            />
            <Input
              id="user-creation-last-name"
              label="Last Name"
              name="user_creation_last_name"
              value={formData.last_name}
              onChange={(e) => handleFieldChange("last_name", e.target.value)}
              placeholder="e.g. Morgan"
              maxLength={MAX_NAME_LENGTH}
              required
              disabled={isViewMode}
            />
            <Input
              id="user-creation-username"
              label="Username"
              name="user_creation_username"
              value={formData.username}
              onChange={(e) => handleFieldChange("username", e.target.value)}
              placeholder="e.g. alex_morgan"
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
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <Select
                  label="Status"
                  value={formData.is_active === false ? "INACTIVE" : "ACTIVE"}
                  onChange={(val) => {
                    if (val === "INACTIVE") {
                      setIsDeactivateModalOpen(true);
                    } else {
                      setFormData((prev) => ({
                        ...prev,
                        is_active: true,
                      }));
                    }
                  }}
                  options={statusOptions}
                  disabled={isViewMode}
                />
              </div>
              {formData.is_active === false && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setIsDeactivateModalOpen(true)}
                  className="mb-0.5 flex items-center gap-1.5 whitespace-nowrap"
                  title="View deactivation details"
                >
                  <Eye className="w-4 h-4" />
                  <span>{isViewMode ? "View" : "Details"}</span>
                </Button>
              )}
            </div>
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
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-sm font-medium text-text-primary dark:text-white">
                  Two-Step Verification (2FA)
                </p>
                {editingUser && (
                  <StatusBadge
                    status={formData.twoFactorEnabled ? "ACTIVE" : "IDLE"}
                    customText={
                      formData.twoFactorEnabled
                        ? editingUser.twoFactorMethod === "TOTP"
                          ? "Authenticator App"
                          : "Email OTP"
                        : "Disabled"
                    }
                  />
                )}
              </div>
              <p className="text-xs text-text-secondary dark:text-gray-400 mt-1 leading-relaxed">
                {!formData.email.trim()
                  ? "Enter a valid email address above before enabling 2-step verification."
                  : formData.twoFactorEnabled && editingUser?.twoFactorMethod === "TOTP"
                  ? "User currently signs in with an Authenticator App. Uncheck and save to disable/reset 2FA if they lost their phone."
                  : "Enables Email OTP on login. Users can also set up an Authenticator App from their Profile."}
              </p>
            </div>
            <ToggleSwitch
              checked={Boolean(formData.twoFactorEnabled)}
              disabled={isViewMode || !formData.email.trim()}
              onChange={(checked) =>
                setFormData((prev) => ({
                  ...prev,
                  twoFactorEnabled: checked,
                }))
              }
            />
          </div>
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

    <Modal
      isOpen={isDeactivateModalOpen}
      onClose={() => setIsDeactivateModalOpen(false)}
      title={isViewMode ? "Deactivation Details" : "Deactivate User"}
      className="max-w-md"
    >
      <div className="space-y-4 px-1">
        <Select
          label="Reason"
          value={formData.deactivationReason || "RESIGNED"}
          onChange={(val) => handleSelectChange("deactivationReason", val)}
          options={deactivationReasonOptions}
          required
          disabled={isViewMode}
        />
        <div>
          <label className="block text-sm font-medium text-text-primary dark:text-gray-200 mb-1.5">
            Last Working Date <span className="text-red-500">*</span>
          </label>
          {isViewMode ? (
            <Input
              id="user-creation-last-working-date-view"
              name="user_creation_last_working_date_view"
              value={formData.lastWorkingDate || "-"}
              disabled
            />
          ) : (
            <DatePicker
              label=""
              selected={
                formData.lastWorkingDate
                  ? new Date(`${formData.lastWorkingDate}T00:00:00`)
                  : null
              }
              onChange={(date) => {
                if (!date) {
                  handleFieldChange("lastWorkingDate", "");
                  return;
                }
                const y = date.getFullYear();
                const m = String(date.getMonth() + 1).padStart(2, "0");
                const d = String(date.getDate()).padStart(2, "0");
                handleFieldChange("lastWorkingDate", `${y}-${m}-${d}`);
              }}
              placeholder="Select last working date"
            />
          )}
        </div>
        <Input
          id="user-creation-remarks"
          label="Remarks"
          name="user_creation_remarks"
          value={formData.deactivationRemarks || ""}
          onChange={(e) =>
            handleFieldChange("deactivationRemarks", e.target.value)
          }
          placeholder="Optional remarks..."
          disabled={isViewMode}
        />
        <div className="flex justify-end gap-3 pt-2 border-t border-gray-100 dark:border-gray-700">
          {isViewMode ? (
            <Button
              type="button"
              variant="secondary"
              onClick={() => setIsDeactivateModalOpen(false)}
            >
              Close
            </Button>
          ) : (
            <>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setIsDeactivateModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={() => {
                  if (!formData.deactivationReason) {
                    toast.error("Please select a deactivation reason.");
                    return;
                  }
                  if (!formData.lastWorkingDate) {
                    toast.error("Please select the last working date.");
                    return;
                  }
                  setFormData((prev) => ({ ...prev, is_active: false }));
                  setIsDeactivateModalOpen(false);
                }}
              >
                Confirm
              </Button>
            </>
          )}
        </div>
      </div>
    </Modal>
    </>
  );
};