import { useState } from "react"

import { BellIcon, Trash2Icon } from "lucide-react"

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
            aria-label={t("notices.title")}
          />
        }
      >
        <BellIcon />
        {unread > 0 ? (
          <span
            className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-medium text-primary-foreground"
            aria-live="polite"
          >
            {unread > 99 ? "99+" : unread}
          </span>
        ) : null}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex items-center justify-between">
            <span>{t("notices.title")}</span>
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
            <p className="px-2 py-3 text-sm text-muted-foreground">
              {t("notices.empty")}
            </p>
          ) : (
            notices.slice(0, 12).map((notice) => (
              <DropdownMenuItem key={notice.id} className="items-start">
                <span
                  className={
                    notice.action === "connected"
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-amber-600 dark:text-amber-400"
                  }
                >
                  ●
                </span>
                <span className="flex-1 truncate font-mono text-xs">
                  {notice.client_id}
                </span>
                <span className="text-xs text-muted-foreground">
                  {new Date(notice.at).toLocaleTimeString(locale, {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  })}
                </span>
              </DropdownMenuItem>
            ))
          )}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
