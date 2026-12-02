import React, { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import { Home } from "lucide-react";
import { toast } from "react-toastify";
import { getPendingTransactionsApi, verifyTransactionApi } from "../../../api/financeApi/accountTransactionApi";
import DataTable from "../../../components/ui/DataTable";
import Button from "../../../components/ui/Button";
import { formatDateTime } from "../../../helper/dateFormatter";
import { usePagePermissions } from "../../../hooks/usePagePermissions";

const PendingApprovalsPage: React.FC = () => {
  const { canUpdate } = usePagePermissions();
  const [transactions, setTransactions] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [verifyingId, setVerifyingId] = useState<number | null>(null);

  const fetchPendingTransactions = async () => {
    setIsLoading(true);
    try {
      const res = await getPendingTransactionsApi();
      setTransactions(res.results || res.data || res);
    } catch (error) {
      toast.error("Failed to fetch pending transactions");
    } finally {
      setIsLoading(false);
    }
  };

  const [, setTzTrigger] = useState(0);

  useEffect(() => {
    fetchPendingTransactions();
    const handleTimezoneChange = () => setTzTrigger((prev) => prev + 1);
    window.addEventListener("timezoneChanged", handleTimezoneChange);
    return () => window.removeEventListener("timezoneChanged", handleTimezoneChange);
  }, []);

  const handleApprove = async (transactionId: number) => {
    if (!canUpdate) {
      toast.error("Action locked: No permission to approve transactions.");
      return;
    }
    setVerifyingId(transactionId);
    try {
      await verifyTransactionApi({ transaction_id: transactionId });
      toast.success("Transaction Approved!");
      setTransactions((prev) => prev.filter((t) => t.id !== transactionId));
    } catch (error) {
      toast.error("Failed to approve transaction.");
    } finally {
      setVerifyingId(null);
    }
  };

  const headers = [
    "Date",
    "Company Name",
    "Transaction Type",
    "Amount / New Limit",
    "Remarks",
    "Actions",
  ];

  return (
    <div className="container mx-auto pb-6">
      <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-text-primary dark:text-white">
            Pending Approvals
          </h1>
          <p className="text-xs text-text-secondary dark:text-gray-400 mt-0.5">
            Manage and review pending payment approval requests.
          </p>
        </div>
        <div className="flex items-center space-x-2 text-sm text-text-secondary">
          <Home size={16} className="text-gray-400" />
          <NavLink to="/dashboard" className="text-gray-400 hover:text-primary">
            Home
          </NavLink>
          <span>/</span>
          <span className="text-text-primary dark:text-white font-medium">Pending Approvals</span>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-lg shadow">
        <DataTable
          headers={headers}
          isLoading={isLoading}
          data={transactions}
          renderRow={(row) => {
            const dateStr = formatDateTime(row.transactionDate);
            const amountVal = Number(row.newLimit) || Number(row.amount) || 0;

            return (
              <tr key={row.id} className="border-b dark:border-gray-700">
                <td className="px-4 py-3 text-sm">{dateStr}</td>
                <td className="px-4 py-3 font-semibold">{row.companyName || row.company_name || `Company ID: ${row.company}`}</td>
                <td className="px-4 py-3 text-sm">{row.transactionType}</td>
                <td className="px-4 py-3 font-medium text-blue-600">{amountVal.toFixed(4)}</td>
                <td className="px-4 py-3 text-sm text-gray-500">{row.remarks || "-"}</td>
                <td className="px-4 py-3">
                  <Button 
                    size="sm" 
                    variant="primary" 
                    onClick={() => handleApprove(row.id)}
                    disabled={verifyingId === row.id || !canUpdate}
                  >
                    {verifyingId === row.id ? "Approving..." : "Approve"}
                  </Button>
                </td>
              </tr>
            );
          }}
        />
      </div>
    </div>
  );
};

export default PendingApprovalsPage;
