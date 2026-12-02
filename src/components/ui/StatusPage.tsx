import React from "react";

interface StatusPageProps {
  code: string;
  title: string;
  description: React.ReactNode;
  illustration: React.ReactNode;
  actions?: React.ReactNode;
  fullScreen?: boolean;
}

const StatusPage: React.FC<StatusPageProps> = ({
  code,
  title,
  description,
  illustration,
  actions,
  fullScreen = false,
}) => {
  return (
    <div
      className={
        fullScreen
          ? "relative min-h-screen w-full bg-secondary dark:bg-gray-900 overflow-hidden flex flex-col items-center justify-center text-center px-6 py-10"
          : "relative flex-1 -m-2.5 md:-mx-4 md:-my-3 overflow-hidden flex flex-col items-center justify-center text-center px-6 py-10"
      }
    >
      {/* Exact corner ambient theme glows */}
      <div
        className="pointer-events-none absolute -top-36 -left-36 w-80 h-80 rounded-full blur-[110px] opacity-20 dark:opacity-15"
        style={{ backgroundColor: "var(--color-primary)" }}
      />
      <div
        className="pointer-events-none absolute -bottom-36 -right-36 w-80 h-80 rounded-full blur-[110px] opacity-20 dark:opacity-15"
        style={{ backgroundColor: "var(--color-primary)" }}
      />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.14] dark:opacity-[0.1]"
        style={{
          backgroundImage: "radial-gradient(circle, var(--color-primary) 1px, transparent 1px)",
          backgroundSize: "24px 24px",
          maskImage: "radial-gradient(ellipse 65% 60% at 50% 50%, black 30%, transparent 100%)",
          WebkitMaskImage: "radial-gradient(ellipse 65% 60% at 50% 50%, black 30%, transparent 100%)",
        }}
      />

      <div className="relative z-10 flex flex-col items-center">
        {illustration}

        <h1 className="text-5xl font-bold text-primary tracking-tight mb-2">{code}</h1>
        <h2 className="text-xl font-semibold text-text-primary dark:text-white mb-2">
          {title}
        </h2>
        <p className="text-sm text-text-secondary dark:text-gray-400 leading-relaxed mb-6">
          {description}
        </p>

        {actions && (
          <div className="flex items-center justify-center gap-3">{actions}</div>
        )}
      </div>
    </div>
  );
};

export default StatusPage;
