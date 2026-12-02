import React, { useState, useEffect } from "react";
import { Home, Shuffle, Cpu, ShieldCheck, Activity } from "lucide-react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { getClientsApi } from "../../../api/clientApi/clientApi";
import { getCountriesApi } from "../../../api/settingApi/countryApi/countryApi";
import { VendorTransformRulesTab } from "./tabs/VendorTransformRulesTab";
import { VendorRouteTestConsoleTab } from "./tabs/VendorRouteTestConsoleTab";
import { VendorCompatibilityTab } from "./tabs/VendorCompatibilityTab";
import { VendorTransformTracesTab } from "./tabs/VendorTransformTracesTab";
import Tabs from "../../../components/ui/Tabs";

export type VendorTransformTab = "compatibility" | "rules" | "simulator" | "traces";

const VendorTransformPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const getInitialTab = (): VendorTransformTab => {
    const params = new URLSearchParams(window.location.search || location.search);
    const tab = params.get("tab");
    if (tab === "compatibility" || location.pathname.includes("compatibility")) return "compatibility";
    if (tab === "simulator" || location.pathname.includes("simulator")) return "simulator";
    if (tab === "traces" || location.pathname.includes("traces")) return "traces";
    if (tab === "rules") return "rules";
    return "rules";
  };

  const [activeTab, setActiveTab] = useState<VendorTransformTab>(getInitialTab);
  const [selectedClientId, setSelectedClientId] = useState<number | null>(() => {
    const params = new URLSearchParams(window.location.search || location.search);
    const cId = params.get("clientId") || params.get("client");
    if (cId) {
      const parsed = Number(cId);
      return !isNaN(parsed) && parsed > 0 ? parsed : null;
    }
    return null;
  });
  const [clients, setClients] = useState<any[]>([]);
  const [countries, setCountries] = useState<any[]>([]);

  useEffect(() => {
    setActiveTab(getInitialTab());
  }, [location.pathname, location.search]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search || location.search);
    const cId = params.get("clientId") || params.get("client");
    if (cId) {
      const parsed = Number(cId);
      if (!isNaN(parsed) && parsed > 0) {
        setSelectedClientId(parsed);
      }
    }
  }, [location.search]);

  const handleTabChange = (tab: VendorTransformTab) => {
    setActiveTab(tab);
    const params = new URLSearchParams(location.search);
    params.set("tab", tab);
    navigate({ pathname: location.pathname, search: params.toString() }, { replace: true });
  };

  const handleClientChange = (id: number | null) => {
    setSelectedClientId(id);
    const params = new URLSearchParams(location.search);
    if (id) {
      params.set("clientId", String(id));
    } else {
      params.delete("clientId");
    }
    navigate({ pathname: location.pathname, search: params.toString() }, { replace: true });
  };

  useEffect(() => {
    const loadSharedData = async () => {
      try {
        const [cRes, countryRes]: [any, any] = await Promise.all([
          getClientsApi(undefined, 1, 1000).catch(() => null),
          getCountriesApi(undefined, 1, 1000).catch(() => null),
        ]);
        setClients(cRes?.results || (Array.isArray(cRes) ? cRes : []));

        const countryList = Array.isArray(countryRes)
          ? countryRes
          : countryRes?.results || [];
        setCountries(
          countryList.map((c: any) => ({
            value: String(c.id),
            label: c.name,
            iso2: c.iso2,
            id: c.id,
            name: c.name,
          }))
        );
      } catch (e) {
        console.error("Failed to load shared data", e);
      }
    };
    loadSharedData();
  }, []);

  return (
    <div className="container mx-auto pb-8">
      {/* Header */}
      <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-text-primary dark:text-white">
            Vendor Transformation
          </h1>
          <p className="text-xs text-text-secondary dark:text-gray-400 mt-0.5">
            Configure vendor format adaptations, carrier compatibility constraints, and real-time route preflight simulations.
          </p>
        </div>
        <div className="flex items-center space-x-2 text-sm text-text-secondary shrink-0">
          <Home size={16} className="text-gray-400" />
          <NavLink to="/dashboard" className="text-gray-400 hover:text-primary">
            Home
          </NavLink>
          <span>/</span>
          <span className="text-gray-400">Route Manager</span>
          <span>/</span>
          <span className="text-text-primary dark:text-white font-medium">Vendor Transformation</span>
        </div>
      </div>

      {/* Main Tabs */}
      <Tabs
        tabs={[
          {
            id: "rules",
            label: "Vendor Rules",
            icon: <Shuffle size={16} />,
          },
          {
            id: "compatibility",
            label: "Compatibility Profiles",
            icon: <ShieldCheck size={16} />,
          },
          {
            id: "simulator",
            label: "Route Simulator",
            icon: <Cpu size={16} />,
          },
          {
            id: "traces",
            label: "Transform Traces",
            icon: <Activity size={16} />,
          },
        ]}
        activeTab={activeTab}
        onChange={(tabId) => handleTabChange(tabId as VendorTransformTab)}
      />

      {/* Tab Contents */}
      {activeTab === "rules" && (
        <VendorTransformRulesTab
          selectedClientId={selectedClientId}
          setSelectedClientId={handleClientChange}
          clients={clients}
          countries={countries}
        />
      )}

      {activeTab === "compatibility" && (
        <VendorCompatibilityTab countries={countries} />
      )}

      {activeTab === "simulator" && (
        <VendorRouteTestConsoleTab
          clients={clients}
          countries={countries}
          selectedClientId={selectedClientId}
          setSelectedClientId={handleClientChange}
        />
      )}

      {activeTab === "traces" && (
        <VendorTransformTracesTab
          selectedClientId={selectedClientId}
          clients={clients}
        />
      )}
    </div>
  );
};

export default VendorTransformPage;
