import React from "react";
import { X } from "lucide-react";

export interface TabItem<T = string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode | number | string;
  badgeVariant?: "default" | "primary" | "success" | "warning" | "danger";
  disabled?: boolean;
  onClose?: () => void;
  title?: string;
}

export interface TabsProps<T = string> {
  tabs: TabItem<T>[];
  activeTab: T;
  onChange: (tabId: T) => void;
  rightContent?: React.ReactNode;
  className?: string;
  tabsClassName?: string;
  variant?: "enclosed" | "line";
  size?: "sm" | "md";
}

export const Tabs = <T extends string = string>({
  tabs,
  activeTab,
  onChange,
  rightContent,
  className = "",
  tabsClassName = "",
  variant = "enclosed",
  size = "md",
}: TabsProps<T>) => {
  const isEnclosed = variant === "enclosed";
  const isSmall = size === "sm";

  const renderBadge = (tab: TabItem<T>, isActive: boolean) => {
    if (tab.badge === undefined || tab.badge === null) return null;

    if (React.isValidElement(tab.badge)) {
      return <span className="inline-flex items-center shrink-0">{tab.badge}</span>;
    }

    let variantClasses = isActive
      ? "bg-primary/10 text-primary dark:bg-primary/20 dark:text-primary-light"
      : "bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400";

    if (tab.badgeVariant === "primary") {
      variantClasses = "bg-primary/10 text-primary dark:bg-primary/20 dark:text-primary-light";
    } else if (tab.badgeVariant === "success") {
      variantClasses = "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800";
    } else if (tab.badgeVariant === "warning") {
      variantClasses = "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400 border border-amber-300 dark:border-amber-800";
    } else if (tab.badgeVariant === "danger") {
      variantClasses = "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400 border border-red-300 dark:border-red-800";
    }

    return (
      <span
        className={`px-1.5 py-0.5 rounded-full font-medium leading-none shrink-0 ${
          isSmall ? "text-[10px]" : "text-xs"
        } ${variantClasses}`}
      >
        {tab.badge}
      </span>
    );
  };

  const containerClasses = isEnclosed
    ? `bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm overflow-hidden mb-4 ${className}`
    : `bg-white dark:bg-gray-800 overflow-hidden ${className}`;

  return (
    <div className={containerClasses}>
      {/* Strictly locked 46px height across every tab bar on all pages */}
      <div className="h-[46px] min-h-[46px] max-h-[46px] flex items-center justify-between border-b border-gray-200 dark:border-gray-700 px-3 sm:px-6 bg-white dark:bg-gray-800">
        {/* Tab Items List - h-full guarantees tabs touch the bottom line */}
        <div
          className={`flex items-center h-full gap-2 sm:gap-4 overflow-x-auto no-scrollbar ${tabsClassName}`}
          role="tablist"
        >
          {tabs.map((tab) => {
            const isActive = tab.id === activeTab;
            const isDisabled = !!tab.disabled;

            return (
              <button
                key={String(tab.id)}
                type="button"
                role="tab"
                aria-selected={isActive}
                disabled={isDisabled}
                title={tab.title || tab.label}
                onClick={() => !isDisabled && onChange(tab.id)}
                className={`group relative h-full flex items-center gap-2 px-2.5 text-sm font-semibold border-b-2 -mb-px whitespace-nowrap transition-colors duration-150 cursor-pointer select-none shrink-0 ${
                  isDisabled
                    ? "opacity-50 cursor-not-allowed border-transparent text-gray-400"
                    : isActive
                    ? "border-primary text-primary"
                    : "border-transparent text-text-secondary hover:text-text-primary dark:text-gray-400 dark:hover:text-gray-200"
                }`}
              >
                {tab.icon && (
                  <span
                    className={`shrink-0 [&>svg]:w-4 [&>svg]:h-4 ${
                      isActive
                        ? "text-primary"
                        : "text-gray-400 dark:text-gray-500 group-hover:text-text-primary dark:group-hover:text-gray-300"
                    }`}
                  >
                    {tab.icon}
                  </span>
                )}

                <span className="truncate">{tab.label}</span>

                {renderBadge(tab, isActive)}

                {tab.onClose && (
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={(e) => {
                      e.stopPropagation();
                      tab.onClose?.();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.stopPropagation();
                        tab.onClose?.();
                      }
                    }}
                    className="opacity-0 group-hover:opacity-100 transition-opacity ml-0.5 p-0.5 text-gray-400 hover:text-red-500 rounded hover:bg-gray-100 dark:hover:bg-gray-700"
                    title="Close tab"
                  >
                    <X size={13} />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Right-side content vertically centered in the locked 46px header */}
        {rightContent && (
          <div className="flex items-center h-full shrink-0 pl-3">
            {rightContent}
          </div>
        )}
      </div>
    </div>
  );
};

export default Tabs;
