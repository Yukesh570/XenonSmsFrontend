import React, { useContext, useState, useEffect } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { RotateCcw, LogOut } from "lucide-react";
import Layout from "../components/layout/Layout";
import Button from "../components/ui/Button";
import StatusPage from "../components/ui/StatusPage";
import type { navUserData } from "../api/navUserRelationApi/navUserRelationApi";
import Login from "../pages/Auth/Login";
import Dashboard from "../pages/Dashboard/Dashboard";
import CustomDashboard from "../pages/CustomDashboard/CustomDashboard";
import CreateSidebar from "../pages/module/ModuleList";
import PermissionsTable from "../pages/role/role";
import { useAuth } from "../context/AuthContext";
import { isAdminUser } from "../hooks/usePagePermissions";
import Profile from "../pages/Auth/Profile";
import TemplatePage from "../pages/template/templateInput";
import CampaignList from "../pages/Campaign/Campaign";
import SmtpServer from "../pages/settings/Smtp/SmtpServer";
import ImapServer from "../pages/settings/Imap/ImapServer";
import EmailTemplatePage from "../pages/Email Template/emailTemplate";
import SendMailPage from "../pages/Send Mail/SendMail";
import Country from "../pages/settings/Country/Country";
import State from "../pages/settings/State/state";
import Currency from "../pages/settings/Currency/Currency";
import Entity from "../pages/settings/Entity/Entity";
import CompanyCategory from "../pages/settings/companyCategory/companyCategory";
import CompanyStatus from "../pages/settings/countryStatus/countryStatus";
import Company from "../pages/Company/Company";
import Vendor from "../pages/Connectivity/Vendor/vendor";
import Smpp from "../pages/Connectivity/Smpp/Smpp";
import Client from "../pages/Client/Client";
import VendorRate from "../pages/Rate/VendorRate";
import CustomerRate from "../pages/Rate/CustomerRate";
import MappingSetup from "../pages/MappingSetup/MappingSetup";
// import Operators from "../pages/Operator/Operator";
import UserLog from "../pages/UserLog/UserLog";
import CustomRoute from "../pages/RouteManager/CustomRoute/CustomRoute";
import { NavItemsContext } from "../context/navItemsContext";
import TimeZone from "../pages/settings/Timezone/Timezone";
import NotFound from "../pages/error/notFound";
import LiveTraffic from "../pages/Report/LiveTraffic";
import MessageReport from "../pages/Report/MessageReport";
import UserAction from "../pages/UserLog/UserAction";
import AddCredit from "../pages/Credit/AddCredit";
import DetailedReport from "../pages/Report/DetailedReport";
import ClientTransaction from "../pages/Transaction/ClientTransaction";
import VendorTransaction from "../pages/Transaction/VendorTransaction";
import InvoiceSetup from "../pages/Finance/InvoiceSetup/InvoiceSetup";
import ClientInvoice from "../pages/Finance/Invoice/ClientInvoice";
import GenerateClientInvoice from "../pages/Finance/Invoice/GenerateClientInvoice";
import VendorInvoice from "../pages/Finance/Invoice/VendorInvoice";
import GenerateVendorInvoice from "../pages/Finance/Invoice/GenerateVendorInvoice";
import AllNotifications from "../pages/Notifications/AllNotifications";
import DLREvent from "../pages/Report/DLREvent";
import RejectedSMSLog from "../pages/Report/RejectedSMSLog";
import MessageAttempt from "../pages/Report/MessageAttempt";
import SmsMessagePart from "../pages/Report/SmsMessagePart";
import OperatorNetworkCode from "../pages/OperatorNetworkCode/OperatorNetworkCode";
import ClientSession from "../pages/ClientSession/ClientSession";
import ClientConnectionLog from "../pages/ClientSession/ClientConnectionLog";
import GeneralSettings from "../pages/settings/GeneralSettings/GeneralSettings";
import CurrencyExchangeRate from "../pages/settings/CurrencyExchangeRate/CurrencyExchangeRate";
import ServerInfo from "../pages/Report/ServerInfo";
import MessageLifecycleExplorer from "../pages/Report/MessageLifecycleExplorer";
import ReliabilityEvidenceCenter from "../pages/Report/ReliabilityEvidenceCenter";
import FinancialReviewCenter from "../pages/Report/FinancialReviewCenter";
import OperationalAlerts from "../pages/Report/OperationalAlerts";
import QueueHealth from "../pages/Report/QueueHealth";
import EmailSource from "../pages/Rate/ImportVendor/EmailSource";
import ImportAttachment from "../pages/Rate/ImportVendor/ImportAttachment";
import ImportAudit from "../pages/Rate/ImportVendor/ImportAudit";
import ImportBatch from "../pages/Rate/ImportVendor/ImportBatch";
import ImportMail from "../pages/Rate/ImportVendor/ImportMail";
import ImportRow from "../pages/Rate/ImportVendor/ImportRow";
import MccMncPrefixRange from "../pages/MccMncPrefix/MccMncPrefixRange";
import MccMncPrefixImportBatch from "../pages/MccMncPrefix/MccMncPrefixImportBatch";
import FindRoute from "../pages/RouteManager/FindRoute";
import PrefixLookup from "../pages/MccMncPrefix/PrefixLookup";
import AnalyticsReport from "../pages/Report/AnalyticsReport";
import UserCreation from "../pages/UserCreation/UserCreation";
import AdminSessionControl from "../pages/AdminSessions/AdminSessionControl";
import VendorCampaign from "../pages/Campaign/VendorCampaign";
import SenderIdManagementModule from "../pages/SenderIdManagement/SenderIdManagementModule";
import MessageFilterManagementModule from "../pages/MessageFilterManagement/MessageFilterManagementModule";
import GovernanceManagementModule from "../pages/Governance/GovernanceManagementModule";
import VendorCompatibilityPage from "../pages/Connectivity/VendorCompatibility/VendorCompatibility";
import VendorTransformPage from "../pages/RouteManager/VendorTransform/VendorTransform";
import LoadingSpinner from "../components/ui/LoadingSpinner";
import SummariseReport from "../pages/Report/SummariseReport";
import MarginReport from "../pages/Report/MarginReport";
import CreditPaymentOverviewPage from "../pages/Finance/Overview/CreditPaymentOverviewPage";
import PendingApprovalsPage from "../pages/Finance/Overview/PendingApprovalsPage";
import NotificationRules from "../pages/Notifications/NotificationRules";
import NotificationEventTypes from "../pages/Notifications/NotificationEventTypes";
import AlertIncidents from "../pages/Notifications/AlertIncidents";
import NotificationDeliveries from "../pages/Notifications/NotificationDeliveries";

export const componentRegistry: Record<string, React.ComponentType<any>> = {
  dashboard: Dashboard,
  "custom-dashboard": CustomDashboard,
  "my-workspace": CustomDashboard,
  navItem: CreateSidebar,
  role: PermissionsTable,
  profile: Profile,
  "user-profile": Profile,
  changePassword: Profile,
  "change-password": Profile,
  notifications: AllNotifications,
  template: TemplatePage,
  clientCampaign: CampaignList,
  smtp: SmtpServer,
  imap: ImapServer,
  emailTemplate: EmailTemplatePage,
  sendMail: SendMailPage,
  country: Country,
  state: State,
  currency: Currency,
  entity: Entity,
  companyCategory: CompanyCategory,
  companyStatus: CompanyStatus,
  timeZone: TimeZone,
  company: Company,
  vendor: Vendor,
  smpp: Smpp,
  client: Client,
  vendorRateGroup: VendorRate,
  customerRateGroup: CustomerRate,
  mappingSetup: MappingSetup,
  // operators: Operators,
  userLog: UserLog,
  userAction: UserAction,
  customRoute: CustomRoute,
  liveTraffic: LiveTraffic,
  liveReport: MessageReport,
  addCredit: AddCredit,
  detailedReport: DetailedReport,
  clientTransaction: ClientTransaction,
  vendorTransaction: VendorTransaction,
  invoiceSetup: InvoiceSetup,
  clientCompanyInvoice: ClientInvoice,
  clientInvoice: ClientInvoice,
  generateClientInvoice: GenerateClientInvoice,
  generateClientCompanyInvoice: GenerateClientInvoice,
  vendorCompanyInvoice: VendorInvoice,
  vendorInvoice: VendorInvoice,
  generateVendorInvoice: GenerateVendorInvoice,
  generateVendorCompanyInvoice: GenerateVendorInvoice,
  messageAttempt: MessageAttempt,
  dlrEvent: DLREvent,
  rejectedSMSLog: RejectedSMSLog,
  smsMessagePart: SmsMessagePart,
  operatorNetworkCode: OperatorNetworkCode,
  clientSession: ClientSession,
  clientConnectionLog: ClientConnectionLog,
  generalSettings: GeneralSettings,
  currencyExchangeRate: CurrencyExchangeRate,
  serverInfo: ServerInfo,
  messageLifecycleExplorer: MessageLifecycleExplorer,
  reliabilityEvidenceCenter: ReliabilityEvidenceCenter,
  financialReviewCenter: FinancialReviewCenter,
  operationalAlerts: OperationalAlerts,
  queueHealth: QueueHealth,
  emailSource: EmailSource,
  importAttachment: ImportAttachment,
  importAudit: ImportAudit,
  importBatch: ImportBatch,
  importMail: ImportMail,
  importRow: ImportRow,
  mccMncPrefixRange: MccMncPrefixRange,
  mccMncPrefixImportBatch: MccMncPrefixImportBatch,
  routeLookup: FindRoute,
  prefixLookup: PrefixLookup,
  analyticsReport: AnalyticsReport,
  userCreation: UserCreation,
  sessionControl: AdminSessionControl,
  vendorCampaign: VendorCampaign,
  senderIdManagement: SenderIdManagementModule,
  messageFilter: MessageFilterManagementModule,
  messageFilterManagement: MessageFilterManagementModule,
  messageTranslation: MessageFilterManagementModule,
  vendorCompatibility: VendorCompatibilityPage,
  vendorTransform: VendorTransformPage,
  governance: GovernanceManagementModule,
  governanceOps: GovernanceManagementModule,

  summariseReport: SummariseReport,
  marginReport: MarginReport,
  overview: CreditPaymentOverviewPage,
  approvals: PendingApprovalsPage,

  // --- Notification / Alerting subsystem ---
  eventTypes: NotificationEventTypes,
  rules: NotificationRules,
  incidents: AlertIncidents,
  deliveries: NotificationDeliveries,
};

export const getComponentByPath = (pathname: string): React.ComponentType<any> => {
  const pathWithoutQuery = pathname.split("?")[0];
  const cleanPath = pathWithoutQuery.replace(/^\//, "");

  if (!cleanPath || cleanPath === "dashboard") return Dashboard;
  if (cleanPath === "custom-dashboard" || cleanPath === "my-workspace") return CustomDashboard;
  if (cleanPath === "profile" || cleanPath === "user-profile" || cleanPath === "change-password") return Profile;
  if (cleanPath === "notifications") return AllNotifications;

  if (componentRegistry[cleanPath]) return componentRegistry[cleanPath];

  const lastSegment = cleanPath.split("/").pop();
  if (lastSegment && componentRegistry[lastSegment]) {
    return componentRegistry[lastSegment];
  }

  return NotFound;
};

const hasReadableNavItem = (items: navUserData[]): boolean =>
  items.some((item) => {
    if (!item?.permission?.read) return false;
    if (item.children && item.children.length > 0) {
      return hasReadableNavItem(item.children);
    }
    return Boolean(item.url);
  });

const AppRoutes = () => {
  const { isAuthenticated, isLoading: isAuthLoading, logout, payload } = useAuth();
  const { navItems, loading: isNavLoading, error: hasNavError } = useContext(NavItemsContext);
  const [navTimeout, setNavTimeout] = useState(false);
  const isAdmin = isAdminUser(payload?.userType);

  useEffect(() => {
    setNavTimeout(false);
    let timer: number;
    if (isAuthenticated && isNavLoading) {
      timer = window.setTimeout(() => {
        setNavTimeout(true);
      }, 10000);
    }
    return () => window.clearTimeout(timer);
  }, [isAuthenticated, isNavLoading]);

  if (isAuthLoading) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-50 dark:bg-gray-900">
        <LoadingSpinner size="lg" text="Authenticating..." />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  if (hasNavError || navTimeout) {
    return (
      <StatusPage
        fullScreen
        code="503"
        title="Connection Failed"
        description={
          <>
            Unable to reach the server to load your navigation menu.
            <br />
            The backend may be offline or unreachable.
          </>
        }
        illustration={
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="w-36 h-36 mb-4"
            viewBox="0 0 200 200"
            fill="none"
          >
            <circle cx="100" cy="100" r="88" stroke="var(--color-primary)" strokeOpacity="0.2" strokeWidth="3" />
            <circle cx="100" cy="100" r="64" fill="var(--color-primary)" fillOpacity="0.12" />
            <path
              d="M68 122H128C136.837 122 144 114.837 144 106C144 97.6946 137.674 90.8698 129.575 90.0757C126.404 77.4027 114.94 68 101.25 68C85.0957 68 72 81.0957 72 97.25C72 97.9687 72.0259 98.6815 72.0769 99.3877C64.1191 101.233 58 108.352 58 116.857C58 119.697 60.3025 122 63.1429 122H68Z"
              fill="var(--color-primary)"
            />
            <path d="M84 82L118 116" stroke="white" strokeWidth="5" strokeLinecap="round" />
          </svg>
        }
        actions={
          <>
            <Button
              variant="secondary"
              leftIcon={<LogOut size={14} />}
              onClick={logout}
            >
              Logout
            </Button>
            <Button
              variant="primary"
              leftIcon={<RotateCcw size={14} />}
              onClick={() => window.location.reload()}
            >
              Retry Connection
            </Button>
          </>
        }
      />
    );
  }

  if (isNavLoading) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-50 dark:bg-gray-900">
        <LoadingSpinner size="lg" text="Loading layout..." />
      </div>
    );
  }

  if (
    !navItems?.results ||
    navItems.results.length === 0 ||
    (!hasReadableNavItem(navItems.results) && !isAdmin)
  ) {
    return (
      <StatusPage
        fullScreen
        code="403"
        title="No Modules Assigned"
        description={
          <>
            Your account does not have any modules assigned yet.
            <br />
            Contact an administrator to grant access.
          </>
        }
        illustration={
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="w-36 h-36 mb-4"
            viewBox="0 0 200 200"
            fill="none"
          >
            <circle cx="100" cy="100" r="88" stroke="var(--color-primary)" strokeOpacity="0.2" strokeWidth="3" />
            <circle cx="100" cy="100" r="64" fill="var(--color-primary)" fillOpacity="0.12" />
            <rect x="68" y="68" width="28" height="28" rx="6" fill="var(--color-primary)" />
            <rect x="104" y="68" width="28" height="28" rx="6" fill="var(--color-primary)" fillOpacity="0.45" />
            <rect x="68" y="104" width="28" height="28" rx="6" fill="var(--color-primary)" fillOpacity="0.45" />
            <rect x="104" y="104" width="28" height="28" rx="6" fill="var(--color-primary)" />
          </svg>
        }
        actions={
          <>
            <Button
              variant="secondary"
              leftIcon={<RotateCcw size={14} />}
              onClick={() => window.location.reload()}
            >
              Refresh
            </Button>
            <Button
              variant="primary"
              leftIcon={<LogOut size={14} />}
              onClick={logout}
            >
              Logout
            </Button>
          </>
        }
      />
    );
  }

  return (
    <Routes>
      <Route path="/login" element={<Navigate to="/dashboard" replace />} />
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="/dashboard/dashboard" element={<Navigate to="/dashboard" replace />} />
      <Route path="/*" element={<Layout />} />
    </Routes>
  );
};

export default AppRoutes;