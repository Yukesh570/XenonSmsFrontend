import React from "react";
import { Check, CheckCircle2, X, XCircle } from "lucide-react";
import { StatusBadge } from "./StatusBadge";

export interface ValidationCriteria {
  length: boolean;
  number: boolean;
  uppercase: boolean;
}

interface PasswordStrengthProps {
  criteria: ValidationCriteria;
  passwordLength: number;
  className?: string;
}

const CRITERIA_LABELS: { key: keyof ValidationCriteria; text: string }[] = [
  { key: "length", text: "6–14 characters" },
  { key: "uppercase", text: "Upper & lowercase (Aa)" },
  { key: "number", text: "Number (0–9)" },
];

const PasswordStrength: React.FC<PasswordStrengthProps> = ({
  criteria,
  passwordLength,
  className = "",
}) => {
  const criteriaMetCount = Object.values(criteria).filter(Boolean).length;
  const allMet = criteriaMetCount === 3;
  const hasStarted = passwordLength > 0;

  let strengthStatus: "VALID" | "WARNING" | "FAILED" | "IDLE" = "IDLE";
  let statusLabel = "";
  let barColor = "bg-gray-300 dark:bg-gray-600";

  if (hasStarted) {
    if (allMet) {
      strengthStatus = "VALID";
      statusLabel = "Strong";
      barColor = "bg-emerald-500";
    } else if (criteria.length && criteriaMetCount >= 2) {
      strengthStatus = "WARNING";
      statusLabel = "Moderate";
      barColor = "bg-amber-500";
    } else {
      strengthStatus = "FAILED";
      statusLabel = "Weak";
      barColor = "bg-red-500";
    }
  }

  return (
    <div
      className={`mt-2.5 flex flex-wrap items-center gap-2 ${className}`}
    >
      {/* Requirement StatusBadges */}
      {CRITERIA_LABELS.map(({ key, text }) => {
        const met = criteria[key];
        const badgeStatus = met ? "VALID" : hasStarted ? "FAILED" : "IDLE";

        return (
          <StatusBadge
            key={key}
            status={badgeStatus}
            className="inline-flex items-center gap-1.5"
            customText={
              <>
                {met ? (
                  <Check size={12} strokeWidth={2.5} className="shrink-0" />
                ) : hasStarted ? (
                  <X size={12} strokeWidth={2.25} className="shrink-0" />
                ) : (
                  <span className="h-1.5 w-1.5 rounded-full bg-gray-400 shrink-0" />
                )}
                <span>{text}</span>
              </>
            }
          />
        );
      })}

      {/* Inline Strength Meter */}
      <div className="inline-flex items-center gap-2 pl-1">
        <span className="hidden sm:inline-block h-3.5 w-px bg-gray-200 dark:bg-gray-700" />
        <div className="flex items-center gap-1 w-16">
          {[1, 2, 3].map((step) => (
            <div
              key={step}
              className={`h-1.5 flex-1 rounded-full transition-colors duration-200 ${
                hasStarted && criteriaMetCount >= step
                  ? barColor
                  : "bg-gray-200 dark:bg-gray-700"
              }`}
            />
          ))}
        </div>
        {hasStarted && (
          <StatusBadge
            status={strengthStatus}
            customText={statusLabel}
            className="inline-flex items-center whitespace-nowrap"
          />
        )}
      </div>
    </div>
  );
};

interface PasswordMatchIndicatorProps {
  password: string;
  confirmPassword: string;
}

export const PasswordMatchIndicator: React.FC<PasswordMatchIndicatorProps> = ({
  password,
  confirmPassword,
}) => {
  if (!confirmPassword) return null;

  const isMatch = password === confirmPassword;

  return (
    <div className="mt-1.5">
      <StatusBadge
        status={isMatch ? "VALID" : "FAILED"}
        className="inline-flex items-center gap-1"
        customText={
          isMatch ? (
            <>
              <CheckCircle2 size={12} className="shrink-0" />
              <span>Passwords match</span>
            </>
          ) : (
            <>
              <XCircle size={12} className="shrink-0" />
              <span>Passwords do not match</span>
            </>
          )
        }
      />
    </div>
  );
};

export default PasswordStrength;

export const validatePassword = (password: string): ValidationCriteria => {
  return {
    length: password.length >= 6 && password.length <= 14,
    number: /[0-9]/.test(password),
    uppercase: /[a-z]/.test(password) && /[A-Z]/.test(password),
  };
};

export const isPasswordValid = (password: string): boolean => {
  return Object.values(validatePassword(password)).every(Boolean);
};
