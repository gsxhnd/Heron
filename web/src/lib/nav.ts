import type { MessageKey } from "./i18n.ts"

export type NavPath =
  | "/"
  | "/clients"
  | "/topics"
  | "/subscriptions"
  | "/rules"
  | "/settings"

export interface NavItem {
  to: NavPath
  key: MessageKey
}

export const NAV_ITEMS: NavItem[] = [
  { to: "/", key: "nav.dashboard" },
  { to: "/clients", key: "nav.clients" },
  { to: "/topics", key: "nav.topics" },
  { to: "/subscriptions", key: "nav.subscriptions" },
  { to: "/rules", key: "nav.rules" },
  { to: "/settings", key: "nav.settings" },
]

/** Whether `pathname` belongs to the nav item at `to`. */
export function isActivePath(to: NavPath, pathname: string): boolean {
  return to === "/"
    ? pathname === "/"
    : pathname === to || pathname.startsWith(`${to}/`)
}

/** Nav item whose section contains `pathname`. */
export function matchNav(pathname: string): NavItem | undefined {
  return NAV_ITEMS.find((item) => isActivePath(item.to, pathname))
}
