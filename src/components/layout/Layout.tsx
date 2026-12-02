import React, { useState, useEffect, useContext, useMemo } from "react";
import { useLocation, useNavigate, UNSAFE_LocationContext as LocationContext } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import Sidebar from "./Sidebar";
import Navbar from "./Navbar";
import PageTabs from "./PageTabs";
import Button from "../ui/Button";
import { NavItemsContext } from "../../context/navItemsContext";
import { TabContext } from "../../context/TabContext";
import { getGeneralSettingsApi } from "../../api/settingApi/generalSettingsApi/generalSettingsApi";
import { getComponentByPath } from "../../routes/AppRoutes";
import { usePagePermissions } from "../../hooks/usePagePermissions";
import type { navUserData } from "../../api/navUserRelationApi/navUserRelationApi";
import NotFound from "../../pages/error/notFound";

const ALWAYS_READABLE_PATHS = new Set([
  "/change-password",
  "/changePassword",
  "/notifications",
]);

const findFirstReadablePath = (items: navUserData[]): string | null => {
  for (const item of items) {
    if (!item?.permission?.read) continue;
    if (item.children && item.children.length > 0) {
      const childPath = findFirstReadablePath(item.children);
      if (childPath) return childPath;
    } else if (item.url) {
      const clean = String(item.url).replace(/^\/+/, "");
      return clean === "dashboard" || clean === "dashboard/dashboard"
        ? "/dashboard"
        : `/${clean}`;
    }
  }
  return null;
};

const GuardedTabContent: React.FC<{
  tabPath: string;
  isActive: boolean;
  Component: React.ComponentType<{ isActive?: boolean }>;
}> = ({ tabPath, isActive, Component }) => {
  const { canRead } = usePagePermissions();
  const { navItems } = useContext(NavItemsContext);
  const navigate = useNavigate();

  const normalizedPath = tabPath.split("?")[0];
  const isAllowed =
    Component === NotFound ||
    ALWAYS_READABLE_PATHS.has(normalizedPath) ||
    canRead;

  if (!isAllowed) {
    const fallbackPath = navItems?.results
      ? findFirstReadablePath(navItems.results)
      : null;

    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-6">
        <div className="w-16 h-16 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center mb-4">
          <ShieldAlert className="w-8 h-8 text-red-600 dark:text-red-400" />
        </div>
        <h2 className="text-2xl font-semibold text-text-primary dark:text-white mb-2">
          Access Denied
        </h2>
        <p className="text-sm text-text-secondary dark:text-gray-400 max-w-md mb-6">
          You do not have permission to view this page. Contact an administrator if you need access.
        </p>
        {fallbackPath && fallbackPath !== normalizedPath && (
          <Button variant="primary" onClick={() => navigate(fallbackPath)}>
            Go to Allowed Page
          </Button>
        )}
      </div>
    );
  }

  return <Component isActive={isActive} />;
};

// Scoped Tab Pane: Freezes the location for this tab so background pages never detect global URL changes
const TabPane: React.FC<{
  tabPath: string;
  tabId: string;
  isActive: boolean;
  Component: React.ComponentType<any>;
}> = React.memo(
  ({ tabPath, tabId, isActive, Component }) => {
    const scopedLocationValue = useMemo(() => {
      const [pathPart, searchPart] = tabPath.split("?");
      return {
        location: {
          pathname: pathPart,
          search: searchPart ? `?${searchPart}` : "",
          hash: "",
          state: null,
          key: tabId,
        },
        navigationType: "PUSH" as any,
      };
    }, [tabPath, tabId]);

    return (
      <div
        className={isActive ? "w-full" : "hidden"}
        style={{ display: isActive ? "block" : "none" }}
      >
        <LocationContext.Provider value={scopedLocationValue}>
          <GuardedTabContent
            tabPath={tabPath}
            isActive={isActive}
            Component={Component}
          />
        </LocationContext.Provider>
      </div>
    );
  },
  (prev, next) =>
    prev.isActive === next.isActive &&
    prev.tabPath === next.tabPath &&
    prev.Component === next.Component
);

const Layout: React.FC = () => {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => {
    const savedState = localStorage.getItem("sidebar_collapsed");
    return savedState ? JSON.parse(savedState) : false;
  });

  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  const location = useLocation();
  const { navItems } = useContext(NavItemsContext);
  const { tabs } = useContext(TabContext);

  // Track visited tabs so inactive tabs can be lazily mounted only after being opened
  const [visitedTabs, setVisitedTabs] = useState<Record<string, boolean>>(() => {
    const rawPath = window.location.pathname;
    const currentPath =
      rawPath === "/" || rawPath === "/dashboard/dashboard"
        ? "/dashboard"
        : rawPath;
    return {
      [currentPath]: true,
    };
  });

  // Mark the active tab as visited when navigating
  useEffect(() => {
    const rawPath = location.pathname;
    const activePath =
      rawPath === "/" || rawPath === "/dashboard/dashboard"
        ? "/dashboard"
        : rawPath;
    if (!visitedTabs[activePath]) {
      setVisitedTabs((prev) => ({ ...prev, [activePath]: true }));
    }
  }, [location.pathname, visitedTabs]);

  // Clean up visited tabs list when tabs are closed
  useEffect(() => {
    const openPaths = new Set(tabs.map((t) => t.path));
    setVisitedTabs((prev) => {
      const next: Record<string, boolean> = {};
      Object.keys(prev).forEach((path) => {
        if (openPaths.has(path)) next[path] = true;
      });
      return next;
    });
  }, [tabs]);

  useEffect(() => {
    localStorage.setItem(
      "sidebar_collapsed",
      JSON.stringify(isSidebarCollapsed)
    );
  }, [isSidebarCollapsed]);

  useEffect(() => {
    const initializeTimezone = async () => {
      try {
        const response = await getGeneralSettingsApi("generalSettings");
        if (response) {
          const prevTz = localStorage.getItem("app_timezone");
          const prevDf = localStorage.getItem("app_date_format");
          const prevDtf = localStorage.getItem("app_datetime_format");

          let hasChanges = false;
          if (response.defaultTimezone && response.defaultTimezone !== prevTz) {
            localStorage.setItem("app_timezone", response.defaultTimezone);
            hasChanges = true;
          }
          if (response.dateFormat && response.dateFormat !== prevDf) {
            localStorage.setItem("app_date_format", response.dateFormat);
            hasChanges = true;
          }
          if (response.datetimeFormat && response.datetimeFormat !== prevDtf) {
            localStorage.setItem("app_datetime_format", response.datetimeFormat);
            hasChanges = true;
          }

          // Only notify application listeners if timezone or format actually changed
          if (hasChanges) {
            window.dispatchEvent(new Event("timezoneChanged"));
          }
        }
      } catch (error) {
        console.error("Failed to fetch initial timezone settings:", error);
      }
    };

    initializeTimezone();
  }, []);

  const toggleSidebar = () => {
    if (window.innerWidth < 768) {
      setIsMobileSidebarOpen(!isMobileSidebarOpen);
    } else {
      setIsSidebarCollapsed(!isSidebarCollapsed);
    }
  };

  useEffect(() => {
    setIsMobileSidebarOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const currentPath = location.pathname.replace(/^\//, "");
    let title = "Xenon SMS";

    let found = false;
    if (navItems?.results) {
      for (const parent of navItems.results) {
        if (parent.url === currentPath) {
          title = `${parent.label} - Xenon SMS`;
          found = true;
          break;
        }
        if (parent.children) {
          const child = parent.children.find((c) => c.url === currentPath);
          if (child) {
            title = `${child.label} - ${parent.label} - Xenon SMS`;
            found = true;
            break;
          }
        }
      }
    }
    if (!found) {
      if (currentPath.includes("change-password"))
        title = "Change Password - Xenon SMS";
      else if (currentPath.includes("login")) title = "Login - Xenon SMS";
    }
    document.title = title;
  }, [location, navItems]);

  const activeNormalizedPath =
    location.pathname === "/" || location.pathname === "/dashboard/dashboard"
      ? "/dashboard"
      : location.pathname;

  return (
    <div className="flex h-screen bg-white dark:bg-gray-900 overflow-hidden">
      <Sidebar
        isCollapsed={isSidebarCollapsed}
        isMobileOpen={isMobileSidebarOpen}
        closeMobileSidebar={() => setIsMobileSidebarOpen(false)}
      />

      <div className="flex-1 flex flex-col h-full w-full overflow-hidden relative">
        <PageTabs />

        <Navbar onToggleSidebar={toggleSidebar} />

        <div className="flex-1 relative overflow-hidden flex flex-col w-full">
          <main className="flex-1 overflow-x-hidden overflow-y-auto bg-secondary dark:bg-gray-900 p-2.5 md:px-4 md:py-3 w-full relative">
            {tabs.map((tab) => {
              const isActive =
                activeNormalizedPath === tab.path ||
                (tab.path !== "/dashboard" && activeNormalizedPath.startsWith(`${tab.path}/`));

              const hasBeenVisited = Boolean(visitedTabs[tab.path] || isActive);

              if (!hasBeenVisited) return null;

              const Component = getComponentByPath(tab.path);

              return (
                <TabPane
                  key={tab.id}
                  tabId={tab.id}
                  tabPath={tab.path}
                  isActive={isActive}
                  Component={Component}
                />
              );
            })}
          </main>
          <div id="page-modal-root" className="pointer-events-none absolute inset-0 z-40 overflow-hidden" />
        </div>
      </div>
    </div>
  );
};

export default Layout;