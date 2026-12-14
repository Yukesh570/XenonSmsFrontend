export interface UserNameLike {
  first_name?: string | null;
  last_name?: string | null;
  username?: string | null;
  isDeleted?: boolean;
  is_active?: boolean;
}

/**
 * Formats a user's full name as "First Last" (falling back to username if
 * neither name is present), appending " (Inactive)" when the user is inactive.
 */
export const formatUserFullName = (user?: UserNameLike | null): string => {
  if (!user) return "";
  const fullName = [user.first_name, user.last_name]
    .map((part) => (part || "").trim())
    .filter(Boolean)
    .join(" ");
  const displayName = fullName || user.username || "";
  if (!displayName) return "";
  const isInactive = Boolean(user.isDeleted) || user.is_active === false;
  return isInactive ? `${displayName} (Inactive)` : displayName;
};
