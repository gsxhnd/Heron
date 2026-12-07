import { useCallback, useMemo, useState } from "react"
import { Link } from "@tanstack/react-router"

import {
  PageHeader,
  QueryState,
  SearchField,
  TableSurface,
} from "@/components/page"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { listSubscriptions } from "@/lib/api"
import { useI18n } from "@/lib/use-i18n"
import { useLoad } from "@/lib/use-load"
import { usePreferences } from "@/stores/preferences"

const PAGE_SIZES = [10, 20, 50, 100] as const

export function SubscriptionsPage() {
  const { t } = useI18n()
  const apiBase = usePreferences((state) => state.apiBase)
  const token = usePreferences((state) => state.token)
  const [search, setSearch] = useState("")
  const [qos, setQos] = useState("all")
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState<(typeof PAGE_SIZES)[number]>(20)

  const load = useCallback(
    () => listSubscriptions({ apiBase, token }),
    [apiBase, token]
  )
  const query = useLoad(load)

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return (query.data ?? []).filter((item) => {
      if (qos !== "all" && item.qos !== Number(qos)) {
        return false
      }
      if (
        needle.length > 0 &&
        !item.client_id.toLowerCase().includes(needle) &&
        !item.topic.toLowerCase().includes(needle)
      ) {
        return false
      }
      return true
    })
  }, [query.data, search, qos])

  const total = filtered.length
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const currentPage = Math.min(page, totalPages)
  const rows = filtered.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  )

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t("subscriptions.title")}
        description={t("subscriptions.description")}
      />
      <div className="flex flex-wrap items-center gap-3">
        <SearchField
          value={search}
          placeholder={t("subscriptions.search")}
          onChange={(value) => {
            setPage(1)
            setSearch(value)
          }}
        />
        <ToggleGroup
          variant="outline"
          spacing={2}
          value={[qos]}
          onValueChange={(values) => {
            const next = values[0]
            if (next) {
              setPage(1)
              setQos(next)
            }
          }}
        >
          <ToggleGroupItem value="all">{t("clients.all")}</ToggleGroupItem>
          <ToggleGroupItem value="0">QoS 0</ToggleGroupItem>
          <ToggleGroupItem value="1">QoS 1</ToggleGroupItem>
          <ToggleGroupItem value="2">QoS 2</ToggleGroupItem>
        </ToggleGroup>
        <ToggleGroup
          variant="outline"
          spacing={2}
          value={[String(pageSize)]}
          onValueChange={(values) => {
            const next = Number(values[0])
            if ((PAGE_SIZES as readonly number[]).includes(next)) {
              setPage(1)
              setPageSize(next as (typeof PAGE_SIZES)[number])
            }
          }}
        >
          {PAGE_SIZES.map((size) => (
            <ToggleGroupItem key={size} value={String(size)}>
              {t("common.pageSize", { count: size })}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <QueryState
        loading={query.loading && !query.data}
        error={query.error}
        empty={rows.length === 0}
        emptyTitle={t("subscriptions.empty")}
      >
        <TableSurface>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("subscriptions.client")}</TableHead>
                <TableHead>{t("subscriptions.topic")}</TableHead>
                <TableHead>{t("subscriptions.qos")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((item) => (
                <TableRow key={`${item.client_id}:${item.topic}`}>
                  <TableCell>
                    <Link
                      to="/clients/$clientId"
                      params={{ clientId: item.client_id }}
                      className="underline-offset-4 hover:underline"
                    >
                      {item.client_id}
                    </Link>
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    <Link
                      to="/topics"
                      search={{ topic: item.topic }}
                      className="underline-offset-4 hover:underline"
                    >
                      {item.topic}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{item.qos}</Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableSurface>
      </QueryState>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {t("clients.page", { page: currentPage, total })}
        </p>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={currentPage <= 1}
            onClick={() => setPage((value) => Math.max(1, value - 1))}
          >
            {t("common.previous")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={currentPage >= totalPages}
            onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
          >
            {t("common.next")}
          </Button>
        </div>
      </div>
    </div>
  )
}
