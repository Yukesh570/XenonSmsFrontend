import React, { useState, useEffect } from "react";
import { toast } from "react-toastify";

import Modal from "../../components/ui/Modal";
import Button from "../../components/ui/Button";
import Input from "../../components/ui/Input";
import Select from "../../components/ui/Select";
import ToggleSwitch from "../../components/ui/ToggleSwitch";

import {
  createClientContactApi,
  updateClientContactApi,
  type ClientContactData,
} from "../../api/clientContactApi/clientContactApi";
import { getClientsApi } from "../../api/clientApi/clientApi";
import {
  type Option,
  CONTACT_TYPE_OPTIONS,
  extractApiError,
} from "./notificationConstants";

interface ClientContactModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  moduleName: string;
  editingData: ClientContactData | null;
  isViewMode?: boolean;
}

const ClientContactModal: React.FC<ClientContactModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  moduleName,
  editingData,
  isViewMode = false,
}) => {
  const [formData, setFormData] = useState({
    client: "",
    name: "",
    designation: "",
    email: "",
    phone: "",
    contactType: "CLIENT_ADMIN",
    isPrimary: false,
    isActive: true,
  });

  const [clientOptions, setClientOptions] = useState<Option[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  // --- Load clients ---
  useEffect(() => {
    if (!isOpen) return;
    getClientsApi("client", 1, 1000)
      .then((res: any) => {
        const list = res?.results || (Array.isArray(res) ? res : []);
        setClientOptions(
          list.map((item: any) => ({
            label: item.name || `Client ${item.id}`,
            value: String(item.id),
          }))
        );
      })
      .catch(() => console.error("Failed to load clients"));
  }, [isOpen]);

  // --- Hydrate ---
  useEffect(() => {
    if (!isOpen) return;
    setFormError("");

    if (editingData) {
      setFormData({
        client: editingData.client ? String(editingData.client) : "",
        name: editingData.name || "",
        designation: editingData.designation || "",
        email: editingData.email || "",
        phone: editingData.phone || "",
        contactType: editingData.contactType || "CLIENT_ADMIN",
        isPrimary: editingData.isPrimary ?? false,
        isActive: editingData.isActive ?? true,
      });
    } else {
      setFormData({
        client: "",
        name: "",
        designation: "",
        email: "",
        phone: "",
        contactType: "CLIENT_ADMIN",
        isPrimary: false,
        isActive: true,
      });
    }
  }, [isOpen, editingData]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSelect = (name: string, value: string) => {
    setFormData({ ...formData, [name]: value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isViewMode) return;

    setFormError("");
    if (!formData.client) {
      setFormError("Client is required.");
      return;
    }
    if (!formData.name.trim()) {
      setFormError("Name is required.");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        client: Number(formData.client),
        name: formData.name,
        designation: formData.designation,
        email: formData.email,
        phone: formData.phone,
        contactType: formData.contactType,
        isPrimary: formData.isPrimary,
        isActive: formData.isActive,
      };

      if (editingData?.id) {
        await updateClientContactApi(editingData.id, payload, moduleName);
        toast.success("Contact updated successfully!");
      } else {
        await createClientContactApi(payload, moduleName);
        toast.success("Contact created successfully!");
      }
      onSuccess();
      onClose();
    } catch (error: any) {
      const message = extractApiError(error, "Failed to save contact.");
      setFormError(message);
      toast.error(message);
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
          ? "View Contact"
          : editingData?.id
            ? "Edit Contact"
            : "Add Contact"
      }
      className="max-w-3xl"
    >
      <form
        onSubmit={handleSubmit}
        className="space-y-6 px-1 max-h-[80vh] overflow-y-auto custom-scrollbar"
      >
        {formError && (
          <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-900/20 dark:text-red-400">
            {formError}
          </div>
        )}

        <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
          <legend className="text-sm font-semibold text-primary px-2">
            Contact Information
          </legend>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Select
              label="Client"
              required
              value={formData.client}
              onChange={(v: string) => handleSelect("client", v)}
              options={clientOptions}
              placeholder="Select Client"
              disabled={isViewMode}
            />
            <Select
              label="Contact Type"
              value={formData.contactType}
              onChange={(v: string) => handleSelect("contactType", v)}
              options={CONTACT_TYPE_OPTIONS}
              clearable={false}
              placeholder="Select Contact Type"
              disabled={isViewMode}
            />
            <Input
              label="Name"
              name="name"
              required
              value={formData.name}
              onChange={handleChange}
              disabled={isViewMode}
            />
            <Input
              label="Designation"
              name="designation"
              value={formData.designation}
              onChange={handleChange}
              disabled={isViewMode}
            />
            <Input
              label="Email"
              name="email"
              type="email"
              value={formData.email}
              onChange={handleChange}
              disabled={isViewMode}
            />
            <Input
              label="Phone"
              name="phone"
              value={formData.phone}
              onChange={handleChange}
              disabled={isViewMode}
            />
          </div>
        </fieldset>

        <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
          <legend className="text-sm font-semibold text-primary px-2">
            Flags
          </legend>
          <div className="flex flex-wrap items-center gap-8">
            <ToggleSwitch
              label="Primary Contact"
              checked={formData.isPrimary}
              onChange={(checked) =>
                !isViewMode &&
                setFormData((prev) => ({ ...prev, isPrimary: checked }))
              }
            />
            <ToggleSwitch
              label="Active"
              checked={formData.isActive}
              onChange={(checked) =>
                !isViewMode &&
                setFormData((prev) => ({ ...prev, isActive: checked }))
              }
            />
          </div>
        </fieldset>

        <div className="flex justify-end pt-4 border-t border-gray-100 dark:border-gray-700">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            className={isViewMode ? "" : "mr-2"}
          >
            {isViewMode ? "Close" : "Cancel"}
          </Button>
          {!isViewMode && (
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {isSubmitting
                ? "Saving..."
                : editingData?.id
                  ? "Update"
                  : "Create"}
            </Button>
          )}
        </div>
      </form>
    </Modal>
  );
};

export default ClientContactModal;
