import type { ReactNode } from "react"
import { InboxIcon, SearchIcon } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { useI18n } from "@/lib/use-i18n"
import { errorMessage } from "@/lib/use-load"

export function PageHeader({
  title,
  description,
  badge,
  actions,
}: {
  title: string
  description: string
  badge?: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="truncate text-xl font-semibold tracking-tight sm:text-2xl">
            {title}
          </h1>
          {badge}
        </div>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {actions}
        </div>
      ) : null}
    </div>
  )
}

export function SearchField({
  value,
  placeholder,
  onChange,
  className,
}: {
  value: string
  placeholder: string
  onChange: (value: string) => void
  className?: string
}) {
  return (
    <div className={`relative min-w-56 flex-1 basis-64 ${className ?? ""}`}>
      <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={value}
        placeholder={placeholder}
        aria-label={placeholder}
        className="bg-card pl-8"
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  )
}

export function TableSurface({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border/80 bg-card shadow-2xs">
      {children}
    </div>
  )
}

export function QueryState({
  loading,
  error,
  empty,
  emptyTitle,
  children,
}: {
  loading: boolean
  error: Error | null
  empty?: boolean
  emptyTitle?: string
  children: ReactNode
}) {
  const { t } = useI18n()
  if (loading && !children) {
    return (
      <div
        className="flex flex-col gap-3 rounded-xl border border-border/70 bg-card p-4"
        aria-busy="true"
      >
        <Skeleton className="h-9 w-full rounded-lg" />
        <Skeleton className="h-9 w-full rounded-lg" />
        <Skeleton className="h-9 w-3/4 rounded-lg" />
        <span className="sr-only">{t("status.loading")}</span>
      </div>
    )
  }
  if (error) {
    return (
      <Alert
        variant="destructive"
        className="border-destructive/30 bg-destructive/5"
      >
        <AlertTitle>{t("status.error")}</AlertTitle>
        <AlertDescription>
          {errorMessage(error, t("status.unauthorized"), t("status.error"))}
        </AlertDescription>
      </Alert>
    )
  }
  if (empty) {
    return (
      <Empty className="border border-border/80 bg-card/60 py-12">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <InboxIcon />
          </EmptyMedia>
          <EmptyTitle>{emptyTitle}</EmptyTitle>
          <EmptyDescription>{emptyTitle}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  return children
}
