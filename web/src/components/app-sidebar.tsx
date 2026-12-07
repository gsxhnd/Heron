import { Link, useRouterState } from "@tanstack/react-router"
import {
  ActivityIcon,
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
import { formatUptime } from "@/lib/format"
import { isActivePath, NAV_ITEMS } from "@/lib/nav"
import { useI18n } from "@/lib/use-i18n"
import { useLive } from "@/stores/live"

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
  const connected = useLive((state) => state.connected)
  const snapshot = useLive((state) => state.snapshot)

  return (
    <Sidebar collapsible="offcanvas">
      <SidebarHeader className="border-b border-sidebar-border/80 px-3 py-3">
        <Link to="/" className="flex items-center gap-2.5 outline-none">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
            <ActivityIcon className="size-4" />
          </div>
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-semibold tracking-tight">
              {t("app.name")}
            </span>
            <span className="truncate text-[11px] text-muted-foreground">
              MQTT Broker
            </span>
          </div>
        </Link>
      </SidebarHeader>
      <SidebarContent className="px-1.5 py-2">
        <SidebarGroup>
          <SidebarGroupLabel className="text-[11px] tracking-wider uppercase">
            {t("command.pages")}
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="gap-1">
              {NAV_ITEMS.map((item) => {
                const Icon = icons[item.to]
                const active = isActivePath(item.to, pathname)
                return (
                  <SidebarMenuItem key={item.to}>
                    <SidebarMenuButton
                      render={<Link to={item.to} />}
                      isActive={active}
                      className="h-9 rounded-lg px-2.5 transition-colors data-active:bg-sidebar-accent data-active:font-medium data-active:text-sidebar-accent-foreground"
                    >
                      <Icon className="size-4" />
                      <span>{t(item.key)}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border/80 p-3">
        <div className="flex flex-col gap-1.5 rounded-lg border border-border/70 bg-background/70 px-3 py-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 font-medium">
              <span className="relative flex size-2">
                {connected ? (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-75" />
                ) : null}
                <span
                  className={
                    connected
                      ? "relative inline-flex size-2 rounded-full bg-success"
                      : "relative inline-flex size-2 rounded-full bg-destructive"
                  }
                />
              </span>
              {connected ? t("dashboard.live") : t("dashboard.offline")}
            </span>
            {snapshot ? (
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                {formatUptime(snapshot.uptime)}
              </span>
            ) : null}
          </div>
          {snapshot ? (
            <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
              <span>
                {t("dashboard.connections")}: {snapshot.connections}
              </span>
              <span>
                {t("dashboard.topics")}: {snapshot.topics}
              </span>
            </div>
          ) : null}
        </div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
