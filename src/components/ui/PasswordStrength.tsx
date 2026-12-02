import React from "react";
import { Check, CheckCircle2, Circle, XCircle } from "lucide-react";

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
  { key: "length", text: "6 to 14 characters" },
  { key: "uppercase", text: "Uppercase & lowercase (Aa)" },
  { key: "number", text: "At least one number (0-9)" },
];

const PasswordStrength: React.FC<PasswordStrengthProps> = ({
  criteria,
  passwordLength,
  className = "",
}) => {
  const criteriaMetCount = Object.values(criteria).filter(Boolean).length;
  const allMet = criteriaMetCount === 3;
  const hasStarted = passwordLength > 0;

  let statusLabel = "";
  let statusBadgeClass = "";
  let barColor = "bg-gray-200 dark:bg-gray-700";

  if (hasStarted) {
    if (allMet) {
      statusLabel = "Strong";
      statusBadgeClass =
        "bg-green-50 text-green-700 border-green-200 dark:bg-green-900/20 dark:text-green-400 dark:border-green-800/60";
      barColor = "bg-green-500";
    } else if (criteria.length && criteriaMetCount >= 2) {
      statusLabel = "Moderate";
      statusBadgeClass =
        "bg-yellow-50 text-yellow-700 border-yellow-200 dark:bg-yellow-900/20 dark:text-yellow-400 dark:border-yellow-800/60";
      barColor = "bg-yellow-500";
    } else {
      statusLabel = "Weak";
      statusBadgeClass =
        "bg-red-50 text-red-700 border-red-200 dark:bg-red-900/20 dark:text-red-400 dark:border-red-800/60";
      barColor = "bg-red-500";
    }
  }

  return (
    <div
      className={`mt-3 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/40 p-3 space-y-2.5 ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-text-secondary dark:text-gray-400">
          Password Requirements
        </span>
        {hasStarted && (
          <span
            className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${statusBadgeClass}`}
          >
            {statusLabel}
          </span>
        )}
      </div>

      {/* Segmented strength bar */}
      <div className="grid grid-cols-3 gap-1.5">
        {[1, 2, 3].map((step) => (
          <div
            key={step}
            className={`h-1 rounded-full transition-colors duration-200 ${
              hasStarted && criteriaMetCount >= step
                ? barColor
                : "bg-gray-200 dark:bg-gray-700"
            }`}
          />
        ))}
      </div>

      <ul className="grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-1.5">
        {CRITERIA_LABELS.map(({ key, text }) => {
          const met = criteria[key];
          return (
            <li
              key={key}
              className={`flex items-center gap-1.5 text-xs transition-colors ${
                met
                  ? "text-green-600 dark:text-green-400 font-medium"
                  : hasStarted
                  ? "text-red-500 dark:text-red-400"
                  : "text-text-secondary dark:text-gray-400"
              }`}
            >
              {met ? (
                <Check size={13} className="shrink-0" />
              ) : (
                <Circle
                  size={10}
                  className={`shrink-0 mx-0.5 ${
                    hasStarted
                      ? "text-red-400 dark:text-red-400"
                      : "text-gray-400 dark:text-gray-500"
                  }`}
                />
              )}
              <span>{text}</span>
            </li>
          );
        })}
      </ul>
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
    <div
      className={`mt-1.5 flex items-center gap-1.5 text-xs font-medium ${
        isMatch
          ? "text-green-600 dark:text-green-400"
          : "text-red-500 dark:text-red-400"
      }`}
    >
      {isMatch ? (
        <>
          <CheckCircle2 size={14} className="shrink-0" />
          <span>Passwords match</span>
        </>
      ) : (
        <>
          <XCircle size={14} className="shrink-0" />
          <span>Passwords do not match</span>
        </>
      )}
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
