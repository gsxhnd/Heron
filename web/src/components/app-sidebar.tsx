import { Link, useRouterState } from "@tanstack/react-router"
import {
  LayoutDashboardIcon,
  RadioIcon,
  ScrollTextIcon,
  SettingsIcon,
  UsersIcon,
  WaypointsIcon,
} from "lucide-react"

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar"
import { isActivePath, NAV_ITEMS } from "@/lib/nav"
import { useI18n } from "@/lib/use-i18n"

const icons = {
  "/": LayoutDashboardIcon,
  "/clients": UsersIcon,
  "/topics": WaypointsIcon,
  "/subscriptions": RadioIcon,
  "/rules": ScrollTextIcon,
  "/settings": SettingsIcon,
} as const

export function AppSidebar() {
  const { t } = useI18n()
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })

  return (
    <Sidebar collapsible="offcanvas">
      <SidebarHeader>
        <div className="px-2 py-1 text-sm font-medium">{t("app.name")}</div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>{t("app.name")}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {NAV_ITEMS.map((item) => {
                const Icon = icons[item.to]
                return (
                  <SidebarMenuItem key={item.to}>
                    <SidebarMenuButton
                      render={<Link to={item.to} />}
                      isActive={isActivePath(item.to, pathname)}
                    >
                      <Icon />
                      <span>{t(item.key)}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter />
      <SidebarRail />
    </Sidebar>
  )
}
