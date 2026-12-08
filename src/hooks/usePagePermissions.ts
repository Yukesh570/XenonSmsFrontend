import { useContext, useMemo } from "react";
import { useLocation } from "react-router-dom";
import { NavItemsContext } from "../context/navItemsContext";
import type { navUserData } from "../api/navUserRelationApi/navUserRelationApi";

export const isAdminUser = (payloadUserType?: string): boolean => {
  if (payloadUserType) {
    return payloadUserType.toUpperCase() === "ADMIN";
  }
  try {
    const rawUser = sessionStorage.getItem("user");
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      return String(parsed?.userType || "").toUpperCase() === "ADMIN";
    }
  } catch {
    // ignore invalid JSON
  }
  return false;
};

export const isRoleNavItem = (item: navUserData): boolean => {
  const cleanUrl = String(item?.url || "").replace(/^\/+|\/+$/g, "");
  return cleanUrl === "role" || cleanUrl.endsWith("/role");
};

export const containsRoleNavItem = (item: navUserData): boolean => {
  if (isRoleNavItem(item)) return true;
  return Boolean(item.children?.some((child) => containsRoleNavItem(child)));
};

export const usePagePermissions = () => {
  const { navItems } = useContext(NavItemsContext);
  const location = useLocation();

  const permissions = useMemo(() => {
    // 1. Clean current path (e.g., "/navItem/" -> "navItem")
    const currentPath = location.pathname.replace(/^\/+|\/+$/g, "");

    if (!navItems?.results || !currentPath) {
      return { canRead: false, canCreate: false, canUpdate: false, canDelete: false };
    }

    // 2. Collect all items into a flat list with inherited parent readability
    interface FlattenedNavItem {
      item: navUserData;
      isReadable: boolean;
      hasChildren: boolean;
    }

    const allItems: FlattenedNavItem[] = [];
    const flattenTree = (items: navUserData[], parentReadable = true) => {
      for (const item of items) {
        const hasChildren = Boolean(item.children && item.children.length > 0);
        const isReadable = parentReadable && Boolean(item.permission?.read);
        allItems.push({ item, isReadable, hasChildren });
        if (hasChildren) {
          flattenTree(item.children!, isReadable);
        }
      }
    };
    flattenTree(navItems.results);

    // 3. Match exact path or direct child path (e.g. "rate/vendorRate/123" -> "rate/vendorRate")
    // Sort by URL length descending so more specific paths (children) match before general ones (parents)
    const sortedItems = [...allItems].sort((a, b) => {
      const aLen = (a.item.url || "").length;
      const bLen = (b.item.url || "").length;
      return bLen - aLen;
    });

    const isDashboardPath =
      currentPath === "dashboard" || currentPath === "dashboard/dashboard";

    const matched = sortedItems.find(({ item, hasChildren }) => {
      const itemUrl = (item.url || "").replace(/^\/+|\/+$/g, "");
      if (!itemUrl) return false;
      if (
        isDashboardPath &&
        (itemUrl === "dashboard" || itemUrl === "dashboard/dashboard")
      ) {
        return true;
      }
      if (itemUrl === currentPath) return true;
      return !hasChildren && currentPath.startsWith(`${itemUrl}/`);
    });

    return {
      canRead: matched ? matched.isReadable : false,
      canCreate:
        matched && matched.isReadable
          ? (matched.item.permission?.write ?? false)
          : false, // Maps to "Add" button
      canUpdate:
        matched && matched.isReadable
          ? (matched.item.permission?.put ?? false)
          : false, // Maps to "Edit" button
      canDelete:
        matched && matched.isReadable
          ? (matched.item.permission?.delete ?? false)
          : false, // Maps to "Delete" button
    };
  }, [navItems, location.pathname]);

  return permissions;
};