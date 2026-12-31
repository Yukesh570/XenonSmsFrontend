import {
  LogOut,
  User,
  Menu,
  Bell,
  HelpCircle,
  Sun,
  Moon,
  Clock,
  ChevronDown,
  Maximize,
  Minimize,
  AlertTriangle,
  Palette,
  RefreshCcw,
  Search,
  X,
} from "lucide-react";
import Button from "../ui/Button";
import { Link, useNavigate } from "react-router-dom";
import { useContext, Fragment, useState, useEffect, useRef, useMemo } from "react";
import { ThemeContext } from "../../context/themeContext";
import { useAuth } from "../../context/AuthContext";
import { NavItemsContext } from "../../context/navItemsContext";
import { isAdminUser, isRoleNavItem } from "../../hooks/usePagePermissions";
import type { navUserData } from "../../api/navUserRelationApi/navUserRelationApi";
import {
  Menu as HeadlessMenu,
  Popover,
  Transition,
  Dialog,
} from "@headlessui/react";
import {
  getAlertBellApi,
  markAlertBellSeenApi,
  type AlertIncidentData,
} from "../../api/alertIncidentApi/alertIncidentApi";
import { formatDateTime } from "../../helper/dateFormatter";

interface NavbarProps {
  onToggleSidebar: () => void;
}

const Navbar = ({ onToggleSidebar }: NavbarProps) => {
  const navigate = useNavigate();
  const { payload, logout } = useAuth();
  const { theme, toggleTheme, primaryColor, changePrimaryColor } =
    useContext(ThemeContext);
  const { navItems } = useContext(NavItemsContext);

  const currentUserInfo = useMemo(() => {
    let storedUser: {
      username?: string;
      userType?: string;
      name?: string;
      first_name?: string;
      last_name?: string;
      full_name?: string;
    } | null = null;
    try {
      const raw = localStorage.getItem("user");
      storedUser = raw ? JSON.parse(raw) : null;
    } catch {
      storedUser = null;
    }

    const username =
      payload?.username ||
      storedUser?.username ||
      storedUser?.name ||
      "";
    const firstName = payload?.first_name || storedUser?.first_name || "";
    const lastName = payload?.last_name || storedUser?.last_name || "";
    const fullName =
      payload?.full_name ||
      storedUser?.full_name ||
      [firstName, lastName].filter(Boolean).join(" ").trim() ||
      username;
    const userType = payload?.userType || storedUser?.userType || "";

    return { username, fullName, userType };
  }, [payload]);

  const [alertIncidents, setAlertIncidents] = useState<AlertIncidentData[]>([]);
  const [alertTotalCount, setAlertTotalCount] = useState(0);
  const [alertUnseenCount, setAlertUnseenCount] = useState(0);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isThemeModalOpen, setIsThemeModalOpen] = useState(false);
  const [localColor, setLocalColor] = useState(primaryColor);
  const [recentColors, setRecentColors] = useState<string[]>([]);

  // Module Search state
  const [searchTerm, setSearchTerm] = useState("");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const searchRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [appTimezone, setAppTimezone] = useState(
    localStorage.getItem("app_timezone") || "UTC"
  );

  const formattedClock = useMemo(() => {
    try {
      const tz = appTimezone && appTimezone.trim() ? appTimezone.trim() : "UTC";
      const datePart = new Intl.DateTimeFormat("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        timeZone: tz,
      }).format(currentTime);
      const timePart = new Intl.DateTimeFormat("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: tz,
      }).format(currentTime);
      return `${datePart} | ${timePart}`;
    } catch {
      const datePart = new Intl.DateTimeFormat("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      }).format(currentTime);
      const timePart = new Intl.DateTimeFormat("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "UTC",
      }).format(currentTime);
      return `${datePart} | ${timePart}`;
    }
  }, [currentTime, appTimezone]);

  // Extract all searchable readable module pages dynamically from navItems context
  const isAdmin = isAdminUser(payload?.userType);

  const searchableModules = useMemo(() => {
    if (!navItems?.results) return [];
    const list: { title: string; path: string; category?: string }[] = [];
    const walk = (
      items: navUserData[],
      parentLabel?: string,
      parentReadable = true
    ) => {
      items.forEach((item) => {
        const itemReadable = parentReadable && Boolean(item.permission?.read);
        const canSearchLeaf = itemReadable || (isAdmin && isRoleNavItem(item));

        if (canSearchLeaf && item.url && item.label) {
          if (!item.children || item.children.length === 0) {
            list.push({
              title: item.label,
              path: `/${item.url}`,
              category: parentLabel,
            });
          }
        }
        if (item.children && item.children.length > 0) {
          walk(item.children, item.label, itemReadable);
        }
      });
    };
    walk(navItems.results);
    return list;
  }, [navItems, isAdmin]);

  // Filter modules based on search input
  const filteredModules = useMemo(() => {
    if (!searchTerm.trim()) return [];
    return searchableModules.filter((item) =>
      item.title.toLowerCase().includes(searchTerm.toLowerCase().trim())
    );
  }, [searchableModules, searchTerm]);

  // Close search dropdown and shrink to icon on click outside
  useEffect(() => {
    const handleClickOutside = (e: Event) => {
      const target = e.target as Node | null;
      if (target && searchRef.current && !searchRef.current.contains(target)) {
        setIsSearchOpen(false);
        if (!searchTerm) {
          setIsSearchExpanded(false);
        }
      }
    };
    document.addEventListener("pointerdown", handleClickOutside, true);
    document.addEventListener("mousedown", handleClickOutside, true);
    return () => {
      document.removeEventListener("pointerdown", handleClickOutside, true);
      document.removeEventListener("mousedown", handleClickOutside, true);
    };
  }, [searchTerm]);

  const handleSelectPage = (path: string) => {
    navigate(path);
    setSearchTerm("");
    setIsSearchOpen(false);
    setIsSearchExpanded(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isSearchOpen || filteredModules.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % filteredModules.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + filteredModules.length) % filteredModules.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (filteredModules[selectedIndex]) {
        handleSelectPage(filteredModules[selectedIndex].path);
      }
    } else if (e.key === "Escape") {
      setIsSearchOpen(false);
      setIsSearchExpanded(false);
    }
  };

  useEffect(() => {
    const handleTimezoneChange = () => {
      setAppTimezone(localStorage.getItem("app_timezone") || "UTC");
    };

    window.addEventListener("timezoneChanged", handleTimezoneChange);
    return () => {
      window.removeEventListener("timezoneChanged", handleTimezoneChange);
    };
  }, []);

  const fetchAlertBell = async () => {
    try {
      const response = await getAlertBellApi();
      if (response) {
        setAlertIncidents(response.results || []);
        setAlertTotalCount(response.count || 0);
        setAlertUnseenCount(response.unseenCount ?? response.openCount ?? 0);
      }
    } catch (error) {
      console.error("Failed to fetch alert bell:", error);
    }
  };

  const handleAlertClick = async (alert: AlertIncidentData) => {
    if (alert.id !== undefined && !alert.isSeen) {
      setAlertIncidents((prev) =>
        prev.map((item) =>
          item.id === alert.id ? { ...item, isSeen: true } : item
        )
      );
      setAlertUnseenCount((prev) => Math.max(0, prev - 1));
      try {
        await markAlertBellSeenApi([alert.id]);
      } catch (error) {
        console.error("Failed to mark alert as seen:", error);
      }
    }
    navigate("/notification/incidents");
  };

  const handleMarkAllAlertsSeen = async () => {
    setAlertIncidents((prev) =>
      prev.map((item) => ({ ...item, isSeen: true }))
    );
    setAlertUnseenCount(0);
    try {
      await markAlertBellSeenApi();
    } catch (error) {
      console.error("Failed to mark all alerts as seen:", error);
    }
  };

  useEffect(() => {
    const savedRecents = localStorage.getItem("recentThemeColors");
    if (savedRecents) {
      try {
        setRecentColors(JSON.parse(savedRecents));
      } catch (e) {
        console.error("Failed to parse recent colors");
      }
    }
    fetchAlertBell();
    window.addEventListener("alertBellRefresh", fetchAlertBell);

    const wsBase = import.meta.env.VITE_WS_BASE_URL;
    if (!wsBase) {
      return () => {
        window.removeEventListener("alertBellRefresh", fetchAlertBell);
      };
    }

    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;

    const connectWs = () => {
      const accessToken = localStorage.getItem("accessToken") || "";
      if (!accessToken || stopped) return;
      ws = new WebSocket(
        `${wsBase}/ws/status/?token=${encodeURIComponent(accessToken)}`
      );
      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.action === "alert_bell_update") {
            fetchAlertBell();
          }
        } catch {
          // ignore malformed messages
        }
      };
      ws.onclose = (event) => {
        if (stopped || event.code === 4001 || event.code === 4003) return;
        reconnectTimer = setTimeout(connectWs, 5000);
      };
    };

    connectWs();
    return () => {
      stopped = true;
      window.removeEventListener("alertBellRefresh", fetchAlertBell);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, []);

  useEffect(() => {
    if (isThemeModalOpen) {
      setLocalColor(primaryColor);
    }
  }, [isThemeModalOpen, primaryColor]);

  useEffect(() => {
    const timerId = setInterval(() => setCurrentTime(new Date()), 60000);
    return () => clearInterval(timerId);
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () =>
      document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  const handleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen();
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      }
    }
  };

  const handleColorChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setLocalColor(e.target.value);
  };

  const handleResetTheme = () => {
    const defaultColor = "#7F58D8";
    setLocalColor(defaultColor);
  };

  const handleSaveAndClose = () => {
    changePrimaryColor(localColor);
    let newRecents = [localColor, ...recentColors];
    newRecents = [...new Set(newRecents)];
    newRecents = newRecents.slice(0, 5);
    setRecentColors(newRecents);
    localStorage.setItem("recentThemeColors", JSON.stringify(newRecents));
    setIsThemeModalOpen(false);
  };

  const isLightColor = (hex: string) => {
    const cleanHex = hex.replace("#", "");
    if (cleanHex.length !== 6) return false;
    const r = parseInt(cleanHex.substring(0, 2), 16);
    const g = parseInt(cleanHex.substring(2, 4), 16);
    const b = parseInt(cleanHex.substring(4, 6), 16);
    const brightness = (r * 299 + g * 587 + b * 114) / 1000;
    return brightness > 200;
  };

  const ThemeToggle = () => (
    <Button
      variant="ghost"
      onClick={toggleTheme}
      title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
    >
      {theme === "dark" ? (
        <Sun className="text-gray-900 dark:text-white" size={20} />
      ) : (
        <Moon className="text-gray-900 dark:text-white" size={20} />
      )}
    </Button>
  );

  return (
    <>
      <header className="h-16 flex justify-between items-center px-6 relative z-[60] bg-white dark:bg-gray-900 shadow-sm transition-colors duration-300">
        <div className="flex items-center">
          <Button variant="ghost" onClick={onToggleSidebar} className="mr-2">
            <Menu className="text-gray-900 dark:text-white transition-colors duration-300" size={24} />
          </Button>
        </div>

        <div className="flex items-center space-x-2">
          {/* Live Clock using state appTimezone */}
          <div className="text-sm text-gray-900 dark:text-white font-medium whitespace-nowrap shrink-0 hidden md:block">
            {formattedClock}
          </div>
          <div className="w-px h-6 bg-gray-200 dark:bg-gray-700 mx-2 hidden md:block shrink-0" />

          {/* Expandable Module Search Bar */}
          {!isSearchExpanded ? (
            <Button
              variant="ghost"
              onClick={() => {
                setIsSearchExpanded(true);
                setIsSearchOpen(true);
                setTimeout(() => searchInputRef.current?.focus(), 50);
              }}
              title="Search module"
            >
              <Search className="text-gray-900 dark:text-white" size={20} />
            </Button>
          ) : (
            <div ref={searchRef} className="relative w-48 sm:w-60 transition-all duration-200">
              <div className="relative flex items-center">
                <Search className="absolute left-3 w-4 h-4 text-gray-400 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setIsSearchOpen(true);
                    setSelectedIndex(0);
                  }}
                  onFocus={() => setIsSearchOpen(true)}
                  onKeyDown={handleKeyDown}
                  placeholder="Search module..."
                  className="w-full py-1.5 pl-9 pr-8 text-xs md:text-sm bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-white border border-transparent rounded-lg focus:outline-none focus:bg-white focus:border-primary dark:focus:bg-gray-900 transition-all"
                />
                <button
                  onClick={() => {
                    setSearchTerm("");
                    setIsSearchOpen(false);
                    setIsSearchExpanded(false);
                  }}
                  className="absolute right-2.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                >
                  <X size={14} />
                </button>
              </div>

              {/* Search Dropdown Results */}
              {isSearchOpen && searchTerm.trim() !== "" && (
                <div className="absolute left-0 right-0 z-[100] mt-1 max-h-60 overflow-y-auto bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-xl shadow-xl py-1 custom-scrollbar">
                  {filteredModules.length > 0 ? (
                    filteredModules.map((item, index) => (
                      <div
                        key={item.path}
                        onClick={() => handleSelectPage(item.path)}
                        onMouseEnter={() => setSelectedIndex(index)}
                        className={`flex items-center justify-between px-3 py-2 text-xs md:text-sm cursor-pointer transition-colors ${
                          index === selectedIndex
                            ? "bg-primary/10 text-primary font-medium dark:bg-primary/20"
                            : "text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700/50"
                        }`}
                      >
                        <span className="truncate pr-2">{item.title}</span>
                        {item.category && (
                          <span className="text-[10px] text-gray-400 dark:text-gray-500 font-normal shrink-0">
                            {item.category}
                          </span>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="px-3 py-3 text-xs text-gray-400 dark:text-gray-500 text-center font-medium">
                      No modules found
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <Button variant="ghost" onClick={handleFullscreen} title={isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"} className="hidden md:flex">
            {isFullscreen ? <Minimize className="text-gray-900 dark:text-white" size={20} /> : <Maximize className="text-gray-900 dark:text-white" size={20} />}
          </Button>

          <ThemeToggle />

          {/* Alert Bell Popover */}
          <Popover className="relative">
            {({ open, close }) => (
              <>
                <Popover.Button
                  as={Button}
                  variant="ghost"
                  onClick={fetchAlertBell}
                  title="Active Alerts"
                  className={`relative transition-all duration-200 ${open ? "bg-gray-100 dark:bg-gray-700" : ""}`}
                >
                  <Bell className="text-gray-900 dark:text-white" size={20} />
                  {alertUnseenCount > 0 && (
                    <span className="absolute top-2 right-2 block h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white dark:ring-gray-900 animate-pulse" />
                  )}
                </Popover.Button>

                <Transition
                  as={Fragment}
                  enter="transition ease-out duration-200"
                  enterFrom="opacity-0 translate-y-1 scale-95"
                  enterTo="opacity-100 translate-y-0 scale-100"
                  leave="transition ease-in duration-150"
                  leaveFrom="opacity-100 translate-y-0 scale-100"
                  leaveTo="opacity-0 translate-y-1 scale-95"
                >
                  <Popover.Panel className="absolute right-0 z-[999] mt-3 w-80 sm:w-96 origin-top-right rounded-xl bg-white dark:bg-gray-800 shadow-2xl ring-1 ring-black/5 focus:outline-none border border-gray-100 dark:border-gray-700 overflow-hidden">
                    <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-700 flex justify-between items-center bg-gray-50/50 dark:bg-gray-800/50">
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-gray-900 dark:text-white">Active Alerts</h3>
                        <span
                          className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                            alertUnseenCount > 0
                              ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300"
                              : "bg-primary/10 text-primary"
                          }`}
                        >
                          {alertUnseenCount > 0
                            ? `${alertUnseenCount} Unseen`
                            : `${alertTotalCount} Active`}
                        </span>
                      </div>
                      {alertUnseenCount > 0 && (
                        <button
                          type="button"
                          onClick={handleMarkAllAlertsSeen}
                          className="text-xs font-semibold text-primary hover:underline"
                        >
                          Mark all seen
                        </button>
                      )}
                    </div>

                    <div className="max-h-[420px] overflow-y-auto divide-y divide-gray-50 dark:divide-gray-700/50 custom-scrollbar">
                      {alertIncidents.length > 0 ? (
                        alertIncidents.map((alert) => {
                          const isCritical =
                            alert.severity === "CRITICAL" ||
                            alert.severity === "EMERGENCY";
                          const isWarning = alert.severity === "WARNING";
                          const badgeColors = isCritical
                            ? "bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400"
                            : isWarning
                              ? "bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400"
                              : "bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400";

                          return (
                            <div
                              key={alert.id}
                              onClick={() => {
                                handleAlertClick(alert);
                                close();
                              }}
                              className={`group relative flex items-start p-4 hover:bg-gray-50 dark:hover:bg-gray-700/30 transition-all cursor-pointer ${
                                alert.isSeen ? "opacity-70" : ""
                              }`}
                            >
                              <div className="flex-shrink-0 mt-1">
                                <div className={`p-2 rounded-lg ${badgeColors}`}>
                                  <AlertTriangle size={16} />
                                </div>
                              </div>
                              <div className="ml-3.5 w-0 flex-1">
                                <div className="flex justify-between items-start gap-2">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    {!alert.isSeen && (
                                      <span className="h-2 w-2 rounded-full bg-red-500 shrink-0" />
                                    )}
                                    <p className="text-sm font-bold text-gray-900 dark:text-white truncate">
                                      {alert.title || "System Alert"}
                                    </p>
                                  </div>
                                  <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 shrink-0">
                                    {alert.status}
                                  </span>
                                </div>
                                {alert.message && (
                                  <p className="mt-1 text-xs text-gray-600 dark:text-gray-400 leading-relaxed line-clamp-2 break-words">
                                    {alert.message}
                                  </p>
                                )}
                                <div className="mt-2 flex items-center justify-between text-[11px] text-gray-400 dark:text-gray-500 font-medium">
                                  <span className="flex items-center">
                                    <Clock size={12} className="mr-1" />
                                    {alert.lastSeenAt
                                      ? formatDateTime(alert.lastSeenAt)
                                      : "Just now"}
                                  </span>
                                  {(alert.occurrenceCount ?? 1) > 1 && (
                                    <span>×{alert.occurrenceCount}</span>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })
                      ) : (
                        <div className="py-12 flex flex-col items-center justify-center text-center px-4">
                          <div className="bg-gray-100 dark:bg-gray-700/50 p-4 rounded-full mb-4">
                            <Bell size={32} className="text-gray-400" />
                          </div>
                          <p className="text-sm font-semibold text-gray-900 dark:text-white">All clear!</p>
                          <p className="text-xs text-gray-500 mt-1">No active alerts right now.</p>
                        </div>
                      )}
                    </div>

                    <div className="p-3 border-t border-gray-100 dark:border-gray-700 text-center bg-white dark:bg-gray-800">
                      <Link
                        to="/notification/incidents"
                        onClick={() => close()}
                        className="text-xs font-bold text-primary hover:underline transition-all block py-1"
                      >
                        View All Incidents
                      </Link>
                    </div>
                  </Popover.Panel>
                </Transition>
              </>
            )}
          </Popover>

          <Button variant="ghost" className="hidden md:flex">
            <HelpCircle className="text-gray-900 dark:text-white transition-colors duration-300" size={20} />
          </Button>
          <div className="w-px h-6 bg-gray-200 dark:bg-gray-700 mx-3 hidden md:block" />

          {/* User Dropdown */}
          <HeadlessMenu as="div" className="relative">
            <div>
              <HeadlessMenu.Button as={Button} variant="ghost" className="flex items-center gap-2.5 px-2.5 !h-auto py-1">
                <div className="h-8 w-8 rounded-full bg-primary-light dark:bg-gray-700 flex items-center justify-center text-primary dark:text-gray-200 shrink-0">
                  <User size={17} />
                </div>
                <div className="hidden sm:flex flex-col items-center justify-center text-center min-w-0 gap-1.5">
                  <span className="text-sm font-medium text-gray-900 dark:text-white max-w-[140px] truncate leading-none">
                    {currentUserInfo.fullName || currentUserInfo.username || currentUserInfo.userType || "User"}
                  </span>
                  {currentUserInfo.userType && currentUserInfo.username && (
                    <span className="inline-flex items-center justify-center rounded-full bg-primary-light dark:bg-gray-700 border border-primary/20 dark:border-gray-600 px-2 py-[2px] text-[9px] leading-none font-semibold uppercase tracking-wide text-primary dark:text-gray-200">
                      {currentUserInfo.userType}
                    </span>
                  )}
                </div>
                <ChevronDown className="h-4 w-4 text-gray-600 dark:text-gray-300 shrink-0" />
              </HeadlessMenu.Button>
            </div>

            <Transition
              as={Fragment}
              enter="transition ease-out duration-100"
              enterFrom="transform opacity-0 scale-95"
              enterTo="transform opacity-100 scale-100"
              leave="transition ease-in duration-75"
              leaveFrom="transform opacity-100 scale-100"
              leaveTo="transform opacity-0 scale-95"
            >
              <HeadlessMenu.Items className="absolute right-0 z-[100] mt-2 w-60 origin-top-right divide-y divide-gray-100 dark:divide-gray-700 overflow-hidden rounded-lg bg-white dark:bg-gray-800 shadow-lg ring-1 ring-black ring-opacity-5 focus:outline-none border border-gray-100 dark:border-gray-700">
                <div className="px-3 py-2.5 bg-gray-50/70 dark:bg-gray-900/40">
                  <p className="text-[10px] font-medium uppercase tracking-wider text-gray-400 dark:text-gray-500">
                    Signed in as
                  </p>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">
                      {currentUserInfo.fullName || currentUserInfo.username || currentUserInfo.userType || "User"}
                    </p>
                    {currentUserInfo.userType && (
                      <span className="shrink-0 rounded-full bg-primary-light dark:bg-gray-700 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary dark:text-gray-200">
                        {currentUserInfo.userType}
                      </span>
                    )}
                  </div>
                </div>
                <div className="px-1 py-1">
                  <HeadlessMenu.Item>
                    {({ active }) => (
                      <Link to="/profile" className={`${active ? "bg-primary text-white" : "text-gray-900 dark:text-white"} group flex w-full items-center rounded-md px-2 py-2 text-sm transition-colors`}>
                        <User className="mr-2 h-5 w-5" /> Profile
                      </Link>
                    )}
                  </HeadlessMenu.Item>
                  <HeadlessMenu.Item>
                    {({ active }) => (
                      <button onClick={() => setIsThemeModalOpen(true)} className={`${active ? "bg-primary text-white" : "text-gray-900 dark:text-white"} group flex w-full items-center rounded-md px-2 py-2 text-sm transition-colors`}>
                        <Palette className="mr-2 h-5 w-5" /> Theme Change
                      </button>
                    )}
                  </HeadlessMenu.Item>
                </div>
                <div className="px-1 py-1">
                  <HeadlessMenu.Item>
                    {({ active }) => (
                      <button onClick={logout} className={`${active ? "bg-primary text-white" : "text-gray-900 dark:text-white"} group flex w-full items-center rounded-md px-2 py-2 text-sm transition-colors`}>
                        <LogOut className="mr-2 h-5 w-5" /> Logout
                      </button>
                    )}
                  </HeadlessMenu.Item>
                </div>
              </HeadlessMenu.Items>
            </Transition>
          </HeadlessMenu>
        </div>
      </header>

      {/* Theme Modal */}
      <Transition appear show={isThemeModalOpen} as={Fragment}>
        <Dialog as="div" className="relative z-[100]" onClose={() => setIsThemeModalOpen(false)}>
          <Transition.Child as={Fragment} enter="ease-out duration-300" enterFrom="opacity-0" enterTo="opacity-100" leave="ease-in duration-200" leaveFrom="opacity-100" leaveTo="opacity-0">
            <div className="fixed inset-0 bg-black/30 backdrop-blur-sm" />
          </Transition.Child>
          <div className="fixed inset-0 overflow-y-auto">
            <div className="flex min-h-full items-center justify-center p-4 text-center">
              <Transition.Child as={Fragment} enter="ease-out duration-300" enterFrom="opacity-0 scale-95" enterTo="opacity-100 scale-100" leave="ease-in duration-200" leaveFrom="opacity-100 scale-100" leaveTo="opacity-0 scale-95">
                <Dialog.Panel className="w-full max-w-sm transform overflow-hidden rounded-2xl bg-white dark:bg-gray-800 p-8 text-left align-middle shadow-2xl transition-all border border-gray-100 dark:border-gray-700">
                  <div className="flex justify-between items-center mb-6">
                    <Dialog.Title as="h3" className="text-lg font-semibold text-gray-900 dark:text-white">Theme Color</Dialog.Title>
                    <button onClick={handleResetTheme} className="text-xs text-gray-500 hover:text-primary flex items-center gap-1 transition-colors">
                      <RefreshCcw size={12} /> Reset
                    </button>
                  </div>
                  <div className="flex flex-col items-center">
                    <div className="relative group mb-6">
                      <div className="w-24 h-24 rounded-full shadow-lg border-[4px] border-white dark:border-gray-700 transition-transform group-hover:scale-105" style={{ backgroundColor: localColor }}></div>
                      <input type="color" value={localColor} onChange={handleColorChange} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer rounded-full" />
                      <div className="absolute bottom-0 right-0 bg-white dark:bg-gray-700 p-2 rounded-full shadow-md pointer-events-none">
                        <Palette size={16} className="text-gray-600 dark:text-gray-300" />
                      </div>
                    </div>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mb-2">Click the circle to pick a color</p>
                    <div className="w-full max-w-[200px] mb-6">
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">#</span>
                        <input
                          type="text"
                          value={localColor.replace("#", "")}
                          onChange={(e) => setLocalColor("#" + e.target.value)}
                          className="w-full pl-7 pr-4 py-2 text-center text-sm font-mono border border-gray-200 dark:border-gray-600 rounded-lg bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-white outline-none uppercase"
                          maxLength={6}
                        />
                      </div>
                    </div>
                    {recentColors.length > 0 && (
                      <div className="w-full">
                        <p className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-2 text-center">Recently Used</p>
                        <div className="flex justify-center gap-3">
                          {recentColors.map((color, index) => (
                            <button key={index} onClick={() => setLocalColor(color)} className="w-8 h-8 rounded-full border border-gray-200 dark:border-gray-600 shadow-sm transition-transform hover:scale-110" style={{ backgroundColor: color }} />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="mt-8">
                    <Button 
                      variant="primary" 
                      onClick={handleSaveAndClose} 
                      className="w-full justify-center transition-all shadow-md border"
                      style={{ 
                        backgroundColor: localColor, 
                        borderColor: isLightColor(localColor) ? "#9ca3af" : localColor,
                        color: isLightColor(localColor) ? "#111827" : "#FFFFFF",
                        boxShadow: isLightColor(localColor) ? "0 4px 12px rgba(0, 0, 0, 0.15)" : undefined
                      }}
                    >
                      Done
                    </Button>
                  </div>
                </Dialog.Panel>
              </Transition.Child>
            </div>
          </div>
        </Dialog>
      </Transition>
    </>
  );
};

export default Navbar;