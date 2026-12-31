import React, { useState, useEffect } from "react";
import { toast } from "react-toastify";

import Modal from "../../components/ui/Modal";
import Button from "../../components/ui/Button";
import Input from "../../components/ui/Input";
import Select from "../../components/ui/Select";
import ToggleSwitch from "../../components/ui/ToggleSwitch";

import {
  createNotificationEventTypeApi,
  updateNotificationEventTypeApi,
  type NotificationEventTypeData,
  type NotificationSeverity,
} from "../../api/notificationEventTypeApi/notificationEventTypeApi";
import {
  EVENT_CATEGORY_OPTIONS,
  EVENT_KIND_OPTIONS,
  SEVERITY_OPTIONS,
  extractApiError,
} from "./notificationConstants";

interface NotificationEventTypeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  moduleName: string;
  editingData: NotificationEventTypeData | null;
  isViewMode?: boolean;
}

const NotificationEventTypeModal: React.FC<NotificationEventTypeModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  moduleName,
  editingData,
  isViewMode = false,
}) => {
  const [formData, setFormData] = useState({
    code: "",
    name: "",
    eventKind: "ALERT",
    category: "TECHNICAL",
    defaultSeverity: "WARNING" as NotificationSeverity,
    titleTemplate: "",
    messageTemplate: "",
    isActive: true,
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setFormError("");
    if (editingData) {
      setFormData({
        code: editingData.code || "",
        name: editingData.name || "",
        eventKind: editingData.eventKind || "ALERT",
        category: editingData.category || "TECHNICAL",
        defaultSeverity: (editingData.defaultSeverity || "WARNING") as NotificationSeverity,
        titleTemplate: editingData.titleTemplate || "",
        messageTemplate: editingData.messageTemplate || "",
        isActive: editingData.isActive ?? true,
      });
    } else {
      setFormData({
        code: "",
        name: "",
        eventKind: "ALERT",
        category: "TECHNICAL",
        defaultSeverity: "WARNING",
        titleTemplate: "",
        messageTemplate: "",
        isActive: true,
      });
    }
  }, [isOpen, editingData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isViewMode) return;

    setFormError("");
    if (!formData.name.trim()) {
      setFormError("Name is required.");
      return;
    }
    const cleanCode =
      editingData?.code ||
      formData.code.trim().toUpperCase().replace(/\s+/g, "_") ||
      formData.name
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, "_")
        .replace(/^_|_$/g, "");
    if (!cleanCode) {
      setFormError("Name must contain at least one letter or number.");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: NotificationEventTypeData = {
        code: cleanCode,
        name: formData.name.trim(),
        eventKind: formData.eventKind,
        category: formData.category,
        defaultSeverity: formData.defaultSeverity,
        titleTemplate: formData.titleTemplate,
        messageTemplate: formData.messageTemplate,
        isActive: formData.isActive,
      };

      if (editingData?.id) {
        await updateNotificationEventTypeApi(editingData.id, payload, moduleName);
        toast.success("Event type updated successfully!");
      } else {
        await createNotificationEventTypeApi(payload, moduleName);
        toast.success("Event type created successfully!");
      }
      onSuccess();
      onClose();
    } catch (error: any) {
      setFormError(extractApiError(error, "Failed to save event type."));
    } finally {
      setIsSubmitting(false);
    }
  };

  const title = isViewMode
    ? "View Event Type"
    : editingData
    ? "Edit Event Type"
    : "Add Event Type";

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} className="max-w-2xl">
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-300">
            {formError}
          </div>
        )}

        <div>
          <Input
            label="Name *"
            name="name"
            value={formData.name}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
              setFormData({ ...formData, name: e.target.value })
            }
            placeholder="e.g. Company Credit Usage"
            disabled={isViewMode}
            required
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Select
            label="Event Kind"
            value={formData.eventKind}
            onChange={(val) => setFormData({ ...formData, eventKind: val })}
            options={EVENT_KIND_OPTIONS}
            disabled={isViewMode}
          />
          <Select
            label="Category"
            value={formData.category}
            onChange={(val) => setFormData({ ...formData, category: val })}
            options={EVENT_CATEGORY_OPTIONS}
            disabled={isViewMode}
          />
          <Select
            label="Default Severity"
            value={formData.defaultSeverity}
            onChange={(val) =>
              setFormData({ ...formData, defaultSeverity: val as NotificationSeverity })
            }
            options={SEVERITY_OPTIONS}
            disabled={isViewMode}
          />
        </div>

        <Input
          label="Title Template"
          name="titleTemplate"
          value={formData.titleTemplate}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
            setFormData({ ...formData, titleTemplate: e.target.value })
          }
          placeholder="e.g. Company {companyId} credit usage at {value}%"
          disabled={isViewMode}
        />

        <div>
          <label className="block text-sm font-medium text-text-primary dark:text-gray-200 mb-1">
            Message Template
          </label>
          <textarea
            rows={3}
            value={formData.messageTemplate}
            onChange={(e) =>
              setFormData({ ...formData, messageTemplate: e.target.value })
            }
            placeholder="Template body (supports {companyId}, {clientId}, {vendorId}, {state}, {value}, {name})"
            disabled={isViewMode}
            className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-3 py-2 text-sm text-text-primary dark:text-white focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-60"
          />
        </div>

        <div className="pt-1">
          <ToggleSwitch
            label="Active"
            checked={formData.isActive}
            onChange={(checked) => setFormData({ ...formData, isActive: checked })}
            disabled={isViewMode}
          />
        </div>

        <div className="flex justify-end gap-3 pt-4 border-t border-gray-200 dark:border-gray-700">
          <Button type="button" variant="secondary" onClick={onClose}>
            {isViewMode ? "Close" : "Cancel"}
          </Button>
          {!isViewMode && (
            <Button type="submit" variant="primary" isLoading={isSubmitting}>
              {editingData ? "Update" : "Create"}
            </Button>
          )}
        </div>
      </form>
    </Modal>
  );
};

export default NotificationEventTypeModal;
