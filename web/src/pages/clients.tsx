import { useCallback, useState } from "react"
import { Link } from "@tanstack/react-router"
import { ArrowDownIcon, ArrowUpIcon, CopyIcon } from "lucide-react"

import {
  PageHeader,
  QueryState,
  SearchField,
  TableSurface,
} from "@/components/page"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { toast } from "@/components/ui/toast"
import { disconnectClient, listClients } from "@/lib/api"
import { formatTime, formatTimestamp, protocolLabel } from "@/lib/format"
import { useI18n } from "@/lib/use-i18n"
import { useLoad } from "@/lib/use-load"
import { preferenceRequest, usePreferences } from "@/stores/preferences"

type SortKey =
  | "client_id"
  | "protocol_version"
  | "ip_address"
  | "connected"
  | "connected_at"

const PAGE_SIZES = [10, 20, 50, 100] as const

function compareClients(
  left: ClientRow,
  right: ClientRow,
  key: SortKey
): number {
  switch (key) {
    case "connected":
      return Number(right.connected) - Number(left.connected)
    case "connected_at":
      return (left.connected_at ?? "").localeCompare(right.connected_at ?? "")
    case "protocol_version":
      return left.protocol_version - right.protocol_version
    case "ip_address":
      return (left.ip_address ?? "").localeCompare(right.ip_address ?? "")
    default:
      return left.client_id.localeCompare(right.client_id)
  }
}

type ClientRow = Awaited<ReturnType<typeof listClients>>["data"][number]

export function ClientsPage() {
  const { locale, t } = useI18n()
  const apiBase = usePreferences((state) => state.apiBase)
  const token = usePreferences((state) => state.token)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState<(typeof PAGE_SIZES)[number]>(20)
  const [clientId, setClientId] = useState("")
  const [connected, setConnected] = useState("all")
  const [protocol, setProtocol] = useState("all")
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({
    key: "client_id",
    dir: "asc",
  })
  const [selected, setSelected] = useState<string[]>([])
  const [confirm, setConfirm] = useState<string[] | null>(null)
  const load = useCallback(
    () =>
      listClients({
        apiBase,
        token,
        page,
        pageSize,
        clientId: clientId.trim(),
        connected: connected === "all" ? undefined : connected === "true",
        protocol: protocol === "all" ? undefined : Number(protocol),
      }),
    [apiBase, token, page, pageSize, clientId, connected, protocol]
  )
  const query = useLoad(load)
  const rows = [...(query.data?.data ?? [])].sort((left, right) => {
    const order = compareClients(left, right, sort.key)
    return sort.dir === "asc" ? order : -order
  })

  function sortBy(key: SortKey) {
    setSort((current) =>
      current.key === key
        ? { key, dir: current.dir === "asc" ? "desc" : "asc" }
        : { key, dir: "asc" }
    )
  }

  async function copy(id: string) {
    try {
      await navigator.clipboard.writeText(id)
      toast.add({ title: t("common.copied"), type: "success" })
    } catch {
      toast.add({ title: t("status.error"), type: "error" })
    }
  }

  async function disconnect(ids: string[]) {
    try {
      await Promise.all(
        ids.map((id) => disconnectClient(id, preferenceRequest()))
      )
      setSelected([])
      setConfirm(null)
      query.reload()
      toast.add({ title: t("action.disconnect"), type: "success" })
    } catch (error) {
      toast.add({
        title: error instanceof Error ? error.message : t("status.error"),
        type: "error",
      })
    }
  }

  const head = (label: string, key: SortKey, className?: string) => (
    <TableHead
      className={className}
      aria-sort={
        sort.key === key
          ? sort.dir === "asc"
            ? "ascending"
            : "descending"
          : "none"
      }
    >
      <button
        type="button"
        className="inline-flex items-center gap-1 hover:text-foreground"
        onClick={() => sortBy(key)}
      >
        {label}
        {sort.key === key ? (
          sort.dir === "asc" ? (
            <ArrowUpIcon className="size-3" />
          ) : (
            <ArrowDownIcon className="size-3" />
          )
        ) : null}
      </button>
    </TableHead>
  )

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t("clients.title")}
        description={t("clients.description")}
        actions={
          <Button
            variant="destructive"
            disabled={selected.length === 0}
            onClick={() => setConfirm(selected)}
          >
            {t("action.disconnectSelected")}
          </Button>
        }
      />
      <div className="flex flex-wrap items-center gap-3">
        <SearchField
          value={clientId}
          placeholder={t("clients.search")}
          onChange={(value) => {
            setPage(1)
            setClientId(value)
          }}
        />
        <ToggleGroup
          variant="outline"
          spacing={2}
          value={[connected]}
          onValueChange={(values) => {
            const next = values[0]
            if (next) {
              setPage(1)
              setConnected(next)
            }
          }}
        >
          <ToggleGroupItem value="all">{t("clients.all")}</ToggleGroupItem>
          <ToggleGroupItem value="true">{t("clients.online")}</ToggleGroupItem>
          <ToggleGroupItem value="false">
            {t("clients.offline")}
          </ToggleGroupItem>
        </ToggleGroup>
        <ToggleGroup
          variant="outline"
          spacing={2}
          value={[protocol]}
          onValueChange={(values) => {
            const next = values[0]
            if (next) {
              setPage(1)
              setProtocol(next)
            }
          }}
        >
          <ToggleGroupItem value="all">{t("clients.all")}</ToggleGroupItem>
          <ToggleGroupItem value="4">3.1.1</ToggleGroupItem>
          <ToggleGroupItem value="5">5.0</ToggleGroupItem>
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
        emptyTitle={t("clients.empty")}
      >
        <TableSurface>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10" />
                {head(t("clients.id"), "client_id")}
                {head(t("clients.protocol"), "protocol_version", "w-20")}
                {head(
                  t("clients.address"),
                  "ip_address",
                  "hidden w-32 md:table-cell"
                )}
                {head(t("clients.status"), "connected", "w-24")}
                {head(t("clients.connectedAt"), "connected_at", "w-24")}
                <TableHead className="hidden w-28 lg:table-cell">
                  {t("clients.username")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((client) => (
                <TableRow key={client.client_id} className="group/row">
                  <TableCell>
                    <Checkbox
                      aria-label={client.client_id}
                      disabled={!client.connected}
                      checked={selected.includes(client.client_id)}
                      onCheckedChange={(checked) => {
                        setSelected((current) =>
                          checked === true
                            ? [...current, client.client_id]
                            : current.filter((id) => id !== client.client_id)
                        )
                      }}
                    />
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1.5">
                      <Link
                        to="/clients/$clientId"
                        params={{ clientId: client.client_id }}
                        className="truncate font-medium underline-offset-4 hover:underline"
                      >
                        {client.client_id}
                      </Link>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        className="shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover/row:opacity-100 focus-visible:opacity-100"
                        aria-label={t("common.copy")}
                        onClick={() => void copy(client.client_id)}
                      >
                        <CopyIcon />
                      </Button>
                    </div>
                  </TableCell>
                  <TableCell>
                    {protocolLabel(client.protocol_version)}
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground md:table-cell">
                    {client.ip_address ?? "—"}
                  </TableCell>
                  <TableCell>
                    <Badge variant={client.connected ? "success" : "outline"}>
                      {client.connected
                        ? t("clients.online")
                        : t("clients.offline")}
                    </Badge>
                  </TableCell>
                  <TableCell
                    className="text-muted-foreground tabular-nums"
                    title={formatTimestamp(client.connected_at, locale)}
                  >
                    {formatTime(client.connected_at, locale)}
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground lg:table-cell">
                    {client.username ?? "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableSurface>
      </QueryState>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {t("clients.page", { page, total: query.data?.total ?? 0 })}
        </p>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((value) => value - 1)}
          >
            {t("common.previous")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={
              !query.data || page * query.data.page_size >= query.data.total
            }
            onClick={() => setPage((value) => value + 1)}
          >
            {t("common.next")}
          </Button>
        </div>
      </div>
      <AlertDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm && confirm.length > 1
                ? t("clients.confirmBatch", { count: confirm.length })
                : t("clients.confirmDisconnect")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.join(", ")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("action.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (confirm) {
                  void disconnect(confirm)
                }
              }}
            >
              {t("action.disconnect")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
