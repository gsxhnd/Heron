import { useCallback, useState } from "react"

import { PageHeader, QueryState } from "@/components/page"
import { useTheme } from "@/components/theme-provider"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { ApiError, systemInfo, systemStatus } from "@/lib/api"
import {
  formatBytes,
  formatNumber,
  formatPercent,
  formatUptime,
} from "@/lib/format"
import type { Locale } from "@/lib/i18n"
import { useI18n } from "@/lib/use-i18n"
import { useLoad } from "@/lib/use-load"
import { usePreferences } from "@/stores/preferences"

type TestResult =
  | { state: "idle" }
  | { state: "testing" }
  | { state: "ok"; latencyMs: number }
  | { state: "error"; message: string }

export function SettingsPage() {
  const { locale, t } = useI18n()
  const { theme, setTheme } = useTheme()
  const apiBase = usePreferences((state) => state.apiBase)
  const token = usePreferences((state) => state.token)
  const setLocale = usePreferences((state) => state.setLocale)
  const setApiBase = usePreferences((state) => state.setApiBase)
  const setToken = usePreferences((state) => state.setToken)
  const [testResult, setTestResult] = useState<TestResult>({ state: "idle" })

  const load = useCallback(async () => {
    const options = { apiBase, token }
    const [status, info] = await Promise.all([
      systemStatus(options),
      systemInfo(options).catch(() => null),
    ])
    return { status, info }
  }, [apiBase, token])
  const query = useLoad(load)

  async function testConnection() {
    setTestResult({ state: "testing" })
    const start = performance.now()
    try {
      await systemStatus({ apiBase, token })
      setTestResult({
        state: "ok",
        latencyMs: Math.max(1, Math.round(performance.now() - start)),
      })
      query.reload()
    } catch (error) {
      const message =
        error instanceof ApiError && error.status === 401
          ? t("status.unauthorized")
          : error instanceof Error
            ? error.message
            : t("status.error")
      setTestResult({ state: "error", message })
    }
  }

  const info = query.data?.info
  const status = query.data?.status

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t("settings.title")}
        description={t("settings.description")}
      />
      <Card>
        <CardHeader>
          <CardTitle>{t("settings.connection")}</CardTitle>
          <CardDescription>{t("settings.connectionHelp")}</CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="api-base">
                {t("settings.baseUrl")}
              </FieldLabel>
              <Input
                id="api-base"
                value={apiBase}
                placeholder="http://127.0.0.1:8080"
                onChange={(event) => {
                  setApiBase(event.target.value)
                  setTestResult({ state: "idle" })
                }}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="api-token">{t("settings.token")}</FieldLabel>
              <Input
                id="api-token"
                type="password"
                value={token}
                autoComplete="off"
                onChange={(event) => {
                  setToken(event.target.value)
                  setTestResult({ state: "idle" })
                }}
              />
            </Field>
            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="outline"
                disabled={testResult.state === "testing"}
                onClick={() => void testConnection()}
              >
                {testResult.state === "testing"
                  ? t("settings.testing")
                  : t("settings.testConnection")}
              </Button>
              {testResult.state === "ok" ? (
                <Badge variant="secondary">
                  {t("settings.testOk", { ms: testResult.latencyMs })}
                </Badge>
              ) : null}
              {testResult.state === "error" ? (
                <span className="text-sm text-destructive">
                  {testResult.message}
                </span>
              ) : null}
            </div>
          </FieldGroup>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("settings.appearance")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Field>
            <FieldLabel>{t("settings.theme")}</FieldLabel>
            <ToggleGroup
              variant="outline"
              value={[theme]}
              onValueChange={(values) => {
                const next = values[0]
                if (next === "light" || next === "dark" || next === "system") {
                  setTheme(next)
                }
              }}
            >
              <ToggleGroupItem value="light">
                {t("settings.themeLight")}
              </ToggleGroupItem>
              <ToggleGroupItem value="dark">
                {t("settings.themeDark")}
              </ToggleGroupItem>
              <ToggleGroupItem value="system">
                {t("settings.themeSystem")}
              </ToggleGroupItem>
            </ToggleGroup>
          </Field>
          <Field>
            <FieldLabel>{t("settings.language")}</FieldLabel>
            <ToggleGroup
              variant="outline"
              value={[locale]}
              onValueChange={(values) => {
                const next = values[0]
                if (next === "zh-CN" || next === "en-US") {
                  setLocale(next satisfies Locale)
                }
              }}
            >
              <ToggleGroupItem value="zh-CN">简体中文</ToggleGroupItem>
              <ToggleGroupItem value="en-US">English</ToggleGroupItem>
            </ToggleGroup>
          </Field>
        </CardContent>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("settings.brokerInfo")}</CardTitle>
          </CardHeader>
          <CardContent>
            <QueryState
              loading={query.loading && !query.data}
              error={query.error}
            >
              {info ? (
                <div className="flex flex-col gap-2 text-sm">
                  <Row
                    label={t("settings.version")}
                    value={info.version || "—"}
                  />
                  <Row
                    label={t("settings.storage")}
                    value={info.storage || "—"}
                  />
                  <Row
                    label={t("settings.authEnabled")}
                    value={
                      info.authentication ? t("common.yes") : t("common.no")
                    }
                  />
                  <Row
                    label={t("settings.aclEnabled")}
                    value={info.acl ? t("common.yes") : t("common.no")}
                  />
                  <Row
                    label={t("settings.maxQueued")}
                    value={formatNumber(
                      info.limits.max_queued_messages,
                      locale
                    )}
                  />
                  <Row
                    label={t("settings.receiveMax")}
                    value={formatNumber(info.limits.receive_maximum, locale)}
                  />
                  <Row
                    label={t("settings.maxPacket")}
                    value={formatBytes(info.limits.max_packet_size)}
                  />
                  <div className="flex flex-col gap-1 pt-2">
                    <span className="text-muted-foreground">
                      {t("settings.listeners")}
                    </span>
                    {info.listeners.length === 0 ? (
                      <span className="text-xs text-muted-foreground">—</span>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {info.listeners.map((listener) => (
                          <Badge
                            key={`${listener.kind}:${listener.bind}`}
                            variant="outline"
                            className="font-mono text-xs"
                          >
                            {listener.kind} · {listener.bind}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">—</p>
              )}
            </QueryState>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("settings.runtime")}</CardTitle>
          </CardHeader>
          <CardContent>
            <QueryState
              loading={query.loading && !query.data}
              error={query.error}
            >
              {status ? (
                <div className="flex flex-col gap-2 text-sm">
                  <Row
                    label={t("dashboard.uptime")}
                    value={formatUptime(status.uptime)}
                  />
                  <Row
                    label={t("dashboard.connections")}
                    value={formatNumber(status.connections, locale)}
                  />
                  {status.sessions !== undefined ? (
                    <Row
                      label={t("dashboard.sessions")}
                      value={formatNumber(status.sessions, locale)}
                    />
                  ) : null}
                  <Row
                    label={t("dashboard.received")}
                    value={formatNumber(status.messages_received, locale)}
                  />
                  <Row
                    label={t("dashboard.sent")}
                    value={formatNumber(status.messages_sent, locale)}
                  />
                  {status.resources ? (
                    <>
                      <Row
                        label={t("dashboard.processCpu")}
                        value={formatPercent(
                          status.resources.process_cpu_percent
                        )}
                      />
                      <Row
                        label={t("dashboard.processMemory")}
                        value={formatBytes(
                          status.resources.process_memory_bytes
                        )}
                      />
                      <Row
                        label={t("dashboard.hostCpu")}
                        value={formatPercent(status.resources.host_cpu_percent)}
                      />
                      <Row
                        label={t("dashboard.hostMemory")}
                        value={`${formatBytes(status.resources.host_memory_used_bytes)} / ${formatBytes(status.resources.host_memory_total_bytes)}`}
                      />
                    </>
                  ) : null}
                </div>
              ) : null}
            </QueryState>
          </CardContent>
        </Card>
      </div>
      <Alert>
        <AlertTitle>{t("settings.security")}</AlertTitle>
        <AlertDescription>{t("settings.securityBody")}</AlertDescription>
      </Alert>
      <Alert>
        <AlertTitle>{t("settings.logs")}</AlertTitle>
        <AlertDescription>{t("settings.logsBody")}</AlertDescription>
      </Alert>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span>{value}</span>
    </div>
  )
}
