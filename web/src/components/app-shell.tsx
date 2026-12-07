import { useEffect } from "react"
import { Link, Outlet, useRouterState } from "@tanstack/react-router"
import { RefreshCwIcon, SearchIcon, WifiOffIcon } from "lucide-react"

import { AppSidebar } from "@/components/app-sidebar"
import { CommandMenu } from "@/components/command-menu"
import { LiveSocket } from "@/components/live-socket"
import { NotificationCenter } from "@/components/notification-center"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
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
  const section = matchNav(pathname)
  const clientDetailId = pathname.startsWith("/clients/")
    ? decodeURIComponent(pathname.slice("/clients/".length))
    : null

  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  useEffect(() => {
    document.title = section
      ? `${t(section.key)} · ${t("app.name")}`
      : t("app.name")
  }, [section, t])

  return (
    <SidebarProvider>
      <LiveSocket />
      <CommandMenu />
      <AppSidebar />
      <SidebarInset className="min-w-0 bg-background">
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b border-border/80 bg-background/85 px-4 backdrop-blur-md sm:px-6">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-1 h-4" />
          <Breadcrumb className="hidden min-w-0 sm:block">
            <BreadcrumbList>
              {section ? (
                clientDetailId ? (
                  <>
                    <BreadcrumbItem>
                      <BreadcrumbLink render={<Link to={section.to} />}>
                        {t(section.key)}
                      </BreadcrumbLink>
                    </BreadcrumbItem>
                    <BreadcrumbSeparator />
                    <BreadcrumbItem>
                      <BreadcrumbPage className="max-w-56 truncate font-mono text-xs">
                        {clientDetailId}
                      </BreadcrumbPage>
                    </BreadcrumbItem>
                  </>
                ) : (
                  <BreadcrumbItem>
                    <BreadcrumbPage className="font-medium">
                      {t(section.key)}
                    </BreadcrumbPage>
                  </BreadcrumbItem>
                )
              ) : (
                <BreadcrumbItem>
                  <BreadcrumbPage>{t("app.name")}</BreadcrumbPage>
                </BreadcrumbItem>
              )}
            </BreadcrumbList>
          </Breadcrumb>
          <div className="ml-auto flex items-center gap-2">
            <Badge
              variant={connected ? "success" : "destructive"}
              className="hidden gap-1.5 sm:inline-flex"
            >
              <span
                className={
                  connected
                    ? "size-1.5 rounded-full bg-success"
                    : "size-1.5 rounded-full bg-destructive"
                }
              />
              {connected ? t("dashboard.live") : t("dashboard.offline")}
            </Badge>
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-2 text-muted-foreground hover:text-foreground"
              onClick={() =>
                window.dispatchEvent(
                  new KeyboardEvent("keydown", { key: "k", ctrlKey: true })
                )
              }
            >
              <SearchIcon className="size-3.5" />
              <span className="hidden md:inline">{t("action.search")}</span>
              <kbd className="hidden rounded border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-block">
                ⌘K
              </kbd>
            </Button>
            <NotificationCenter />
            <Button
              variant="outline"
              size="icon-sm"
              className="h-8 w-8"
              aria-label={t("action.refresh")}
              title={t("action.refresh")}
              onClick={() => window.dispatchEvent(new Event("heron:refresh"))}
            >
              <RefreshCwIcon className="size-3.5" />
            </Button>
          </div>
        </header>
        <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 px-4 py-5 sm:px-6 sm:py-6">
          {!connected ? (
            <Alert
              variant="destructive"
              className="border-destructive/30 bg-destructive/5"
            >
              <WifiOffIcon />
              <AlertTitle>{t("app.offlineTitle")}</AlertTitle>
              <AlertDescription>{t("app.offlineBody")}</AlertDescription>
            </Alert>
          ) : null}
          <Outlet />
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}
