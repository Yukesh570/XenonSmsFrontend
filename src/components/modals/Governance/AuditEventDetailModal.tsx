import React from "react";
import Modal from "../../ui/Modal";
import Button from "../../ui/Button";
import Input from "../../ui/Input";
import TextArea from "../../ui/TextArea";
import type { GovernanceAuditEventDto } from "../../../api/governanceApi/governanceApi";
import { formatDateTime, getEntityLabel } from "../../../pages/Governance/governanceUiHelpers";

interface AuditEventDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  event: GovernanceAuditEventDto | null;
}

export const AuditEventDetailModal: React.FC<AuditEventDetailModalProps> = ({
  isOpen,
  onClose,
  event,
}) => {
  if (!isOpen || !event) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Audit Event Details — ${event.action}`}
      className="max-w-4xl"
    >
      <div className="space-y-5 max-h-[80vh] overflow-y-auto px-1">
        {/* Event Overview */}
        <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
          <legend className="text-sm font-semibold text-primary px-2">
            Event Overview
          </legend>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <Input
              label="Event ID"
              value={event.eventId || "-"}
              disabled
              className="font-mono text-xs"
            />
            <Input label="Action" value={event.action || "-"} disabled />
            <Input label="Decision" value={event.decision || "-"} disabled />
            <Input label="Timestamp" value={formatDateTime(event.timestamp)} disabled />
          </div>
        </fieldset>

        {/* Actor & Target */}
        <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
          <legend className="text-sm font-semibold text-primary px-2">
            Actor & Target
          </legend>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <Input label="Actor" value={event.actorUsername || "system"} disabled />
            <Input label="Actor Role" value={event.actorRole || "-"} disabled />
            <Input label="Source IP" value={event.sourceIP || "-"} disabled />
            <Input label="Rule Type" value={getEntityLabel(event.entityType) || "-"} disabled />
            <Input
              label="Target ID"
              value={event.targetId ? `#${event.targetId}` : "-"}
              disabled
              className="font-mono"
            />
            <Input
              label="Client Scope"
              value={
                event.clientScope__name ||
                (event.clientScope ? `Client #${event.clientScope}` : "Global")
              }
              disabled
            />
          </div>
        </fieldset>

        {/* Integrity Hashes & Correlation */}
        <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
          <legend className="text-sm font-semibold text-primary px-2">
            Integrity Hashes & Correlation
          </legend>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Input
              label="Previous Hash"
              value={event.oldHash || "-"}
              disabled
              className="font-mono text-xs"
            />
            <Input
              label="New Hash"
              value={event.newHash || "-"}
              disabled
              className="font-mono text-xs"
            />
            <Input
              label="Correlation ID"
              value={event.correlationId || "-"}
              disabled
              className="font-mono text-xs"
            />
          </div>
        </fieldset>

        {/* Reason */}
        <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
          <legend className="text-sm font-semibold text-primary px-2">
            Reason
          </legend>
          <TextArea
            label=""
            value={event.reason || "No reason recorded."}
            disabled
            rows={2}
          />
        </fieldset>

        {/* Redacted Diff / Payload */}
        <fieldset className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
          <legend className="text-sm font-semibold text-primary px-2">
            Redacted Diff / Payload
          </legend>
          <TextArea
            label=""
            value={
              event.redactedDiff && Object.keys(event.redactedDiff).length > 0
                ? JSON.stringify(event.redactedDiff, null, 2)
                : "No diff payload recorded."
            }
            disabled
            rows={7}
            className="font-mono text-xs"
          />
        </fieldset>

        {/* Footer Actions */}
        <div className="flex justify-end pt-4 border-t border-gray-100 dark:border-gray-700">
          <Button type="button" variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
};

export default AuditEventDetailModal;
