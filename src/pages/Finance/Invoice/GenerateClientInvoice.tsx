import React, { useState, useEffect, useContext } from "react";
import { Home } from "lucide-react";
import { NavLink, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { NavItemsContext } from "../../../context/navItemsContext";

// --- APIs ---
import { generateClientCompanyInvoiceApi as generateClientInvoiceApi } from "../../../api/financeApi/clientInvoiceApi";
import { getCompaniesApi as getClientsApi } from "../../../api/companyApi/companyApi";
import { getallAMUserApi } from "../../../api/userApi/userApi";
import { getTimezoneApi } from "../../../api/settingApi/timezoneApi/timezoneApi";

// --- Components ---
import Button from "../../../components/ui/Button";
import Select from "../../../components/ui/Select";
import DatePicker from "../../../components/ui/DatePicker";
import { InvoicePreviewModal } from "../../../components/modals/Finance/InvoicePreviewModal";
import {
  getNowDateInAppTimezone,
  convertZonedDateTimeToUTC,
} from "../../../helper/dateFormatter";
import { usePagePermissions } from "../../../hooks/usePagePermissions";

interface Option {
  label: string;
  value: string;
}

const GenerateClientInvoice: React.FC = () => {
  const { canCreate } = usePagePermissions();
  const navigate = useNavigate();
  const { navItems } = useContext(NavItemsContext);

  const findClientInvoiceUrl = (): string => {
    const walk = (items: any[]): string | null => {
      for (const item of items) {
        if (
          item.url &&
          (item.url.endsWith("clientCompanyInvoice") || item.url.endsWith("clientInvoice")) &&
          !item.url.toLowerCase().includes("generate")
        ) {
          return item.url;
        }
        if (item.children && item.children.length > 0) {
          const found = walk(item.children);
          if (found) return found;
        }
      }
      return null;
    };
    const found = navItems?.results ? walk(navItems.results) : null;
    const url = found || "/finance/invoice/clientBilling/clientCompanyInvoice";
    return url.startsWith("/") ? url : `/${url}`;
  };

  const [formData, setFormData] = useState({
    accountManager: "",
    client: "",
  });

  const [fromDate, setFromDate] = useState<Date | null>(null);
  const [toDate, setToDate] = useState<Date | null>(null);
  const [invoiceDate, setInvoiceDate] = useState<Date | null>(() => getNowDateInAppTimezone());
  const [timezone, setTimezone] = useState<string>("");

  const [amOptions, setAmOptions] = useState<Option[]>([]);
  const [clientOptions, setClientOptions] = useState<Option[]>([]);
  const [timezoneOptions, setTimezoneOptions] = useState<Option[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
  const [previewPdfUrl, setPreviewPdfUrl] = useState<string | null>(null);

useEffect(() => {
    const fetchData = async () => {
      try {
        // 1. Fetch Clients
        const clientsResponse: any = await getClientsApi("client", 1, 1000);
        let clientsData = clientsResponse?.results || (Array.isArray(clientsResponse) ? clientsResponse : []);
        setClientOptions(clientsData.map((c: any) => ({ label: c.name, value: String(c.id) })));

        // 2. Fetch Users using the endpoint
        try {
          const userInfoRes = await getallAMUserApi();
          let mappedUsers: Option[] = [];
          let currentUserId = "";

          if (Array.isArray(userInfoRes) || userInfoRes?.results) {
            const usersArray = Array.isArray(userInfoRes) ? userInfoRes : userInfoRes.results;
            mappedUsers = usersArray.map((u: any) => ({
              label: u.username || u.name || `User ${u.id}`,
              value: String(u.id)
            }));
          }
          else if (userInfoRes && userInfoRes.id !== undefined) {
            currentUserId = String(userInfoRes.id);
            const currentUserName = userInfoRes.username || userInfoRes.name || `User ${userInfoRes.id}`;
            mappedUsers = [{ label: currentUserName, value: currentUserId }];
          }

          setAmOptions([{ label: "None", value: "0" }, ...mappedUsers]);

          if (currentUserId) {
            setFormData((prev) => ({ ...prev, accountManager: currentUserId }));
          }

        } catch (e) {
          console.warn("Could not fetch user info");
          setAmOptions([{ label: "None", value: "0" }]);
        }

        // 3. Fetch Timezones
        try {
          const tzRes: any = await getTimezoneApi("timezone", 1, 1000);
          const rawTz = tzRes?.results || tzRes?.data?.results || tzRes?.data || tzRes;
          const tzList = Array.isArray(rawTz) ? rawTz : [];
          const mappedTz: Option[] = tzList
            .filter((t: any) => t?.name)
            .map((t: any) => ({
              label: t.utcOffset ? `${t.name} (${t.utcOffset})` : String(t.name),
              value: String(t.name),
            }));
          setTimezoneOptions(mappedTz);
        } catch (e) {
          console.warn("Could not fetch timezones");
        }

      } catch (error) {
        console.error("Failed to load data:", error);
        toast.error("Failed to load dropdown options.");
      }
    };
    fetchData();
  }, []);

  const getPayload = () => {
    if (!formData.client || !timezone || !fromDate || !toDate || !invoiceDate) return null;

    return {
      accountManager: formData.accountManager && formData.accountManager !== "0" ? Number(formData.accountManager) : null,
      company: Number(formData.client),
      fromDate: convertZonedDateTimeToUTC(fromDate, timezone),
      toDate: convertZonedDateTimeToUTC(toDate, timezone),
      invoiceDate: convertZonedDateTimeToUTC(invoiceDate, timezone),
    };
  };

  const handlePreview = async () => {
    const payload = getPayload();
    if (!payload) {
      toast.error("Please fill in Company, Timezone, and all Date fields to preview.");
      return;
    }

    setIsPreviewing(true);
    try {
      const res = await generateClientInvoiceApi(payload, "PREVIEW");

      if (res && res.pdfBase64) {
        setPreviewPdfUrl(`data:application/pdf;base64,${res.pdfBase64}`);
        setIsPreviewModalOpen(true);
      } else {
        toast.error("Could not generate PDF preview.");
      }

    } catch (error: any) {
      const errorData = error.response?.data;
      const errorMsg = errorData?.detail || errorData?.error || "Preview calculation failed.";
      toast.error(errorMsg);
    } finally {
      setIsPreviewing(false);
    }
  };

  const handleCloseModal = () => {
    setIsPreviewModalOpen(false);
    if (previewPdfUrl && previewPdfUrl.startsWith("blob:")) {
      window.URL.revokeObjectURL(previewPdfUrl);
    }
    setPreviewPdfUrl(null);
  };

  const handleGenerate = async () => {
    if (!canCreate) {
      toast.error("Action locked: No permission to generate invoices.");
      return;
    }
    const payload = getPayload();
    if (!payload) {
      toast.error("Please fill in Company, Timezone, and all Date fields to generate.");
      return;
    }

    setIsSubmitting(true);
    try {
      await generateClientInvoiceApi(payload, "GENERATE");
      handleCloseModal();

      const loadingToastId = toast("Generating invoice, please wait...", {
        isLoading: true,
        type: "info",
        theme: "colored",
      });
      await new Promise((resolve) => setTimeout(resolve, 4000));
      toast.dismiss(loadingToastId);

      toast.success("Company Client Invoice generated successfully!");
      navigate(findClientInvoiceUrl());
    } catch (error: any) {
      const errorData = error.response?.data;
      const errorMsg = errorData?.detail || errorData?.error || (errorData ? JSON.stringify(errorData) : "Failed to generate invoice.");
      toast.error(errorMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="container mx-auto">
      <div className="mb-8 flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-text-primary dark:text-white">
          Generate Client Invoice
        </h1>
        <div className="flex items-center space-x-2 text-sm text-text-secondary">
          <Home size={16} className="text-gray-400" />
          <NavLink to="/dashboard" className="text-gray-400 hover:text-primary">
            Home
          </NavLink>
          <span>/</span>
          <span className="text-text-primary dark:text-white">Finance</span>
          <span>/</span>
          <span className="text-text-primary dark:text-white">Generate Client Invoice</span>
        </div>
      </div>

      <div className="max-w-xl mx-auto p-6 bg-white rounded-xl shadow-card dark:bg-gray-800">
        <form noValidate className="space-y-5" onSubmit={(e) => { e.preventDefault(); handleGenerate(); }}>

          <Select
            label="Account Manager"
            value={formData.accountManager}
            onChange={(v) => setFormData({ ...formData, accountManager: v })}
            options={[...amOptions]}
            placeholder="Select Account Manager"
          />

          <Select
            label="Company *"
            value={formData.client}
            onChange={(v) => setFormData({ ...formData, client: v })}
            options={[...clientOptions]}
            placeholder="Select Company"
          />

          <hr className="dark:border-gray-700" />

          <Select
            label="Timezone *"
            value={timezone}
            onChange={(v) => setTimezone(v)}
            options={timezoneOptions}
            placeholder="Select Timezone"
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <DatePicker
              label="From Date *"
              selected={fromDate}
              onChange={(val) => setFromDate(val)}
              showTimeSelect
            />
            <DatePicker
              label="To Date *"
              selected={toDate}
              onChange={(val) => setToDate(val)}
              showTimeSelect
            />
          </div>

          <DatePicker
            label="Invoice Date *"
            selected={invoiceDate}
            onChange={(val) => setInvoiceDate(val)}
            showTimeSelect
          />

          <div className="pt-3 flex justify-end space-x-3">
            <Button
              type="button"
              variant="secondary"
              onClick={handlePreview}
              disabled={isPreviewing || isSubmitting}
            >
              {isPreviewing ? "Calculating..." : "Preview"}
            </Button>

            <Button
              type="submit"
              variant="primary"
              disabled={isSubmitting || isPreviewing || !canCreate}
            >
              {isSubmitting ? "Generating..." : "Generate"}
            </Button>
          </div>
        </form>
      </div>

      <InvoicePreviewModal
        isOpen={isPreviewModalOpen}
        onClose={handleCloseModal}
        pdfUrl={previewPdfUrl}
        title="Client Invoice Preview"
      />
    </div>
  );
};

export default GenerateClientInvoice;