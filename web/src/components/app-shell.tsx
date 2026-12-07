import { useEffect } from "react"
import { Outlet, useRouterState } from "@tanstack/react-router"
import { RefreshCwIcon, SearchIcon, WifiOffIcon } from "lucide-react"

import { AppSidebar } from "@/components/app-sidebar"
import { CommandMenu } from "@/components/command-menu"
import { LiveSocket } from "@/components/live-socket"
import { NotificationCenter } from "@/components/notification-center"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { matchNav } from "@/lib/nav"
import { useI18n } from "@/lib/use-i18n"
import { useLive } from "@/stores/live"

export function AppShell() {
  const { locale, t } = useI18n()
  const connected = useLive((state) => state.connected)
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })

  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  useEffect(() => {
    const section = matchNav(pathname)
    document.title = section
      ? `${t(section.key)} · ${t("app.name")}`
      : t("app.name")
  }, [pathname, t])

  return (
    <SidebarProvider>
      <LiveSocket />
      <CommandMenu />
      <AppSidebar />
      <SidebarInset>
        <header className="flex h-12 items-center gap-2 border-b px-4">
          <SidebarTrigger />
          <Separator orientation="vertical" className="h-4" />
          <div className="ml-auto flex items-center gap-2">
            <Badge variant={connected ? "secondary" : "outline"}>
              {connected ? t("dashboard.live") : t("dashboard.offline")}
            </Badge>
            <NotificationCenter />
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.dispatchEvent(new Event("heron:refresh"))}
            >
              <RefreshCwIcon data-icon="inline-start" />
              {t("action.refresh")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                window.dispatchEvent(
                  new KeyboardEvent("keydown", { key: "k", ctrlKey: true })
                )
              }
            >
              <SearchIcon data-icon="inline-start" />
              {t("action.search")}
            </Button>
          </div>
        </header>
        {!connected ? (
          <Alert variant="destructive" className="m-4 pb-0 sm:m-4">
            <WifiOffIcon />
            <AlertTitle>{t("app.offlineTitle")}</AlertTitle>
            <AlertDescription>{t("app.offlineBody")}</AlertDescription>
          </Alert>
        ) : null}
        <div className="flex flex-1 flex-col gap-4 p-4">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
