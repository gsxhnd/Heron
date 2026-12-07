import { useState } from "react"
import { Link } from "@tanstack/react-router"
import { BellIcon, Trash2Icon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useI18n } from "@/lib/use-i18n"
import { useLive } from "@/stores/live"

/** Recent connect and disconnect events, with an unread counter. */
export function NotificationCenter() {
  const { locale, t } = useI18n()
  const notices = useLive((state) => state.notices)
  const unread = useLive((state) => state.unread)
  const markRead = useLive((state) => state.markRead)
  const clearNotices = useLive((state) => state.clearNotices)
  const [open, setOpen] = useState(false)

  return (
    <DropdownMenu
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) {
          markRead()
        }
      }}
    >
      <DropdownMenuTrigger
        render={
          <Button
            variant="outline"
            size="icon-sm"
            className="relative h-8 w-8"
            aria-label={t("notices.title")}
          />
        }
      >
        <BellIcon className="size-3.5" />
        {unread > 0 ? (
          <span
            className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground shadow-xs"
            aria-live="polite"
          >
            {unread > 99 ? "99+" : unread}
          </span>
        ) : null}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-84 p-1.5">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex items-center justify-between px-2 py-1.5">
            <span className="text-xs font-semibold text-foreground">
              {t("notices.title")}
            </span>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={t("notices.clear")}
              disabled={notices.length === 0}
              onClick={clearNotices}
            >
              <Trash2Icon />
            </Button>
          </DropdownMenuLabel>
          {notices.length === 0 ? (
            <p className="px-2 py-6 text-center text-xs text-muted-foreground">
              {t("notices.empty")}
            </p>
          ) : (
            <div className="flex max-h-80 flex-col gap-0.5 overflow-y-auto">
              {notices.slice(0, 15).map((notice) => (
                <DropdownMenuItem
                  key={notice.id}
                  render={
                    <Link
                      to="/clients/$clientId"
                      params={{ clientId: notice.client_id }}
                    />
                  }
                  className="flex items-center gap-2.5 rounded-md px-2 py-2"
                >
                  <span
                    className={
                      notice.action === "connected"
                        ? "size-2 shrink-0 rounded-full bg-success"
                        : "size-2 shrink-0 rounded-full bg-warning"
                    }
                  />
                  <span className="min-w-0 flex-1 truncate font-mono text-xs">
                    {notice.client_id}
                  </span>
                  <Badge
                    variant={
                      notice.action === "connected" ? "success" : "warning"
                    }
                    className="h-4 px-1.5 text-[10px]"
                  >
                    {notice.action === "connected"
                      ? t("clients.online")
                      : t("clients.offline")}
                  </Badge>
                  <span className="shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums">
                    {new Date(notice.at).toLocaleTimeString(locale, {
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                    })}
                  </span>
                </DropdownMenuItem>
              ))}
            </div>
          )}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
