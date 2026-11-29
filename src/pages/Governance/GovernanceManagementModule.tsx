import React, { useEffect, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { Home } from "lucide-react";
import { getClientsApi } from "../../api/clientApi/clientApi";
import { GovernanceHubTab } from "./tabs/GovernanceHubTab";

const GovernanceManagementModule: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const [selectedClientId, setSelectedClientId] = useState<number | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const cId = params.get("clientId") || params.get("client");
    if (cId) {
      const parsed = Number(cId);
      return !isNaN(parsed) && parsed > 0 ? parsed : null;
    }
    return null;
  });
  const [clients, setClients] = useState<any[]>([]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const cId = params.get("clientId") || params.get("client");
    if (cId) {
      const parsed = Number(cId);
      if (!isNaN(parsed) && parsed > 0) {
        setSelectedClientId(parsed);
      }
    }
  }, [location.search]);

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
    const loadClients = async () => {
      try {
        const res: any = await getClientsApi(undefined, 1, 1000).catch(() => null);
        setClients(res?.results || (Array.isArray(res) ? res : []));
      } catch (e) {
        console.error("Failed to load clients for Governance & Ops", e);
      }
    };
    loadClients();
  }, []);

  return (
    <div className="w-full pb-8">
      {/* Header */}
      <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-text-primary dark:text-white">
            Governance & Operations
          </h1>
          <p className="text-xs text-text-secondary dark:text-gray-400 mt-0.5">
            Approval workflows, immutable version history, operational analytics, audit logs, and governance policies.
          </p>
        </div>
        <div className="flex items-center space-x-2 text-sm text-text-secondary">
          <Home size={16} className="text-gray-400" />
          <NavLink to="/dashboard" className="text-gray-400 hover:text-primary">
            Home
          </NavLink>
          <span>/</span>
          <span className="text-text-primary dark:text-white font-medium">
            Governance & Ops
          </span>
        </div>
      </div>

      <GovernanceHubTab
        selectedClientId={selectedClientId}
        setSelectedClientId={handleClientChange}
        clients={clients}
      />
    </div>
  );
};

export default GovernanceManagementModule;
