import { useEffect, useState } from "react"
import { useNavigate } from "@tanstack/react-router"
import { MoonIcon, RefreshCwIcon, SunIcon } from "lucide-react"

import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import { useTheme } from "@/components/theme-provider"
import { NAV_ITEMS } from "@/lib/nav"
import { useI18n } from "@/lib/use-i18n"

export function CommandMenu() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const { theme, setTheme } = useTheme()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        setOpen((value) => !value)
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "r") {
        event.preventDefault()
        window.dispatchEvent(new Event("heron:refresh"))
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  const close = () => setOpen(false)

  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      title={t("action.search")}
      description={t("command.placeholder")}
    >
      <Command>
        <CommandInput placeholder={t("command.placeholder")} />
        <CommandList>
          <CommandEmpty>{t("command.empty")}</CommandEmpty>
          <CommandGroup heading={t("command.pages")}>
            {NAV_ITEMS.map((item) => (
              <CommandItem
                key={item.to}
                value={t(item.key)}
                onSelect={() => {
                  close()
                  void navigate({ to: item.to })
                }}
              >
                {t(item.key)}
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandGroup heading={t("command.actions")}>
            <CommandItem
              onSelect={() => {
                close()
                window.dispatchEvent(new Event("heron:refresh"))
              }}
            >
              <RefreshCwIcon />
              {t("command.refresh")}
            </CommandItem>
            <CommandItem
              onSelect={() => {
                close()
                setTheme(theme === "dark" ? "light" : "dark")
              }}
            >
              {theme === "dark" ? <SunIcon /> : <MoonIcon />}
              {t("command.toggleTheme")}
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>
    </CommandDialog>
  )
}
