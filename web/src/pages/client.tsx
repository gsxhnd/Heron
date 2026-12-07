import { useCallback, useState } from "react"
import { Link, useNavigate, useParams } from "@tanstack/react-router"
import { CopyIcon } from "lucide-react"

import { PageHeader, QueryState } from "@/components/page"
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
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { toast } from "@/components/ui/toast"
import {
  ApiError,
  clearSession,
  disconnectClient,
  getClient,
  listSubscriptions,
} from "@/lib/api"
import { formatNumber, formatTime, protocolLabel } from "@/lib/format"
import { useI18n } from "@/lib/use-i18n"
import { useLoad } from "@/lib/use-load"
import { preferenceRequest, usePreferences } from "@/stores/preferences"

export function ClientPage() {
  const { clientId } = useParams({ from: "/clients/$clientId" })
  const navigate = useNavigate()
  const { locale, t } = useI18n()
  const apiBase = usePreferences((state) => state.apiBase)
  const token = usePreferences((state) => state.token)
  const [confirm, setConfirm] = useState<"disconnect" | "clear" | null>(null)
  const load = useCallback(async () => {
    const options = { apiBase, token }
    const [client, subscriptions] = await Promise.all([
      getClient(clientId, options),
      listSubscriptions(options),
    ])
    return {
      client,
      subscriptions: subscriptions.filter(
        (item) => item.client_id === clientId
      ),
    }
  }, [apiBase, token, clientId])
  const query = useLoad(load)
  const client = query.data?.client
  const notFound = query.error instanceof ApiError && query.error.status === 404

  async function copy() {
    try {
      await navigator.clipboard.writeText(clientId)
      toast.add({ title: t("common.copied"), type: "success" })
    } catch {
      toast.add({ title: t("status.error"), type: "error" })
    }
  }

  async function disconnect() {
    try {
      await disconnectClient(clientId, preferenceRequest())
      toast.add({ title: t("action.disconnect"), type: "success" })
      setConfirm(null)
      query.reload()
    } catch (error) {
      toast.add({
        title: error instanceof Error ? error.message : t("status.error"),
        type: "error",
      })
    }
  }

  async function clear() {
    try {
      await clearSession(clientId, preferenceRequest())
      toast.add({ title: t("clients.cleared"), type: "success" })
      setConfirm(null)
      void navigate({ to: "/clients" })
    } catch (error) {
      toast.add({
        title: error instanceof Error ? error.message : t("status.error"),
        type: "error",
      })
      setConfirm(null)
    }
  }

  if (notFound) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title={clientId} description={t("clients.detail")} />
        <Empty>
          <EmptyHeader>
            <EmptyTitle>{t("clients.notFound")}</EmptyTitle>
            <EmptyDescription>{t("clients.notFoundBody")}</EmptyDescription>
          </EmptyHeader>
          <Button render={<Link to="/clients" />}>{t("nav.clients")}</Button>
        </Empty>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={clientId}
        description={t("clients.detail")}
        actions={
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="icon-sm"
              aria-label={t("common.copy")}
              onClick={() => void copy()}
            >
              <CopyIcon />
            </Button>
            <Button
              variant="outline"
              render={<Link to="/clients" />}
              nativeButton={false}
            >
              {t("nav.clients")}
            </Button>
            <Button variant="outline" onClick={() => setConfirm("clear")}>
              {t("clients.clearSession")}
            </Button>
            <Button
              variant="destructive"
              disabled={!client?.connected}
              onClick={() => setConfirm("disconnect")}
            >
              {t("action.disconnect")}
            </Button>
          </div>
        }
      />
      <QueryState loading={query.loading && !query.data} error={query.error}>
        {client ? (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>{t("clients.detail")}</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-2 text-sm">
                <Row
                  label={t("clients.protocol")}
                  value={protocolLabel(client.protocol_version)}
                />
                <Row
                  label={t("clients.address")}
                  value={client.ip_address ?? "—"}
                />
                <Row
                  label={t("clients.username")}
                  value={client.username ?? t("clients.anonymous")}
                />
                <Row
                  label={t("clients.status")}
                  value={
                    <Badge variant={client.connected ? "success" : "outline"}>
                      {client.connected
                        ? t("clients.online")
                        : t("clients.offline")}
                    </Badge>
                  }
                />
                <Row
                  label={t("clients.connectedAt")}
                  value={
                    client.connected_at
                      ? formatTime(client.connected_at, locale)
                      : "—"
                  }
                />
                <Row
                  label={t("clients.keepAlive")}
                  value={t("common.seconds", { value: client.keep_alive })}
                />
                <Row
                  label={t("clients.cleanStart")}
                  value={client.clean_start ? t("common.yes") : t("common.no")}
                />
                <Row
                  label={t("clients.sessionExpiry")}
                  value={
                    client.session_expiry === null
                      ? t("clients.expiryNever")
                      : client.session_expiry === 0
                        ? t("clients.expiryZero")
                        : t("common.seconds", { value: client.session_expiry })
                  }
                />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>{t("clients.queues")}</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-2 text-sm">
                <Row
                  label={t("clients.queued")}
                  value={formatNumber(client.queued_messages, locale)}
                />
                <Row
                  label={t("clients.inflight")}
                  value={formatNumber(client.inflight_messages, locale)}
                />
                <Row
                  label={t("clients.subscriptions")}
                  value={formatNumber(
                    query.data?.subscriptions.length ?? 0,
                    locale
                  )}
                />
              </CardContent>
            </Card>
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>{t("clients.subscriptions")}</CardTitle>
              </CardHeader>
              <CardContent>
                {(query.data?.subscriptions.length ?? 0) === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t("subscriptions.empty")}
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("subscriptions.topic")}</TableHead>
                        <TableHead className="w-16">
                          {t("subscriptions.qos")}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {query.data?.subscriptions.map((item) => (
                        <TableRow key={item.topic}>
                          <TableCell className="font-mono text-xs">
                            {item.topic}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">{item.qos}</Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </div>
        ) : null}
      </QueryState>
      <AlertDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm === "clear"
                ? t("clients.clearTitle")
                : t("clients.confirmDisconnect")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "clear" ? t("clients.clearBody") : clientId}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("action.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (confirm === "clear") {
                  void clear()
                } else if (confirm === "disconnect") {
                  void disconnect()
                }
              }}
            >
              {confirm === "clear"
                ? t("clients.clearSession")
                : t("action.disconnect")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="flex items-center">{value}</span>
    </div>
  )
}
