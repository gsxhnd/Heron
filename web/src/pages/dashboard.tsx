import { useCallback, useState, type ComponentType } from "react"
import {
  ActivityIcon,
  ClockIcon,
  CpuIcon,
  RadioIcon,
  UsersIcon,
  WaypointsIcon,
} from "lucide-react"
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  XAxis,
} from "recharts"

import { PageHeader, QueryState } from "@/components/page"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { listSubscriptions, listTopics, systemStatus } from "@/lib/api"
import {
  formatBytes,
  formatClock,
  formatNumber,
  formatRate,
  formatUptime,
} from "@/lib/format"
import { usePolling } from "@/lib/use-load"
import { useTopicRates } from "@/lib/use-topic-rates"
import { useI18n } from "@/lib/use-i18n"
import { useLoad } from "@/lib/use-load"
import { useLive } from "@/stores/live"
import { usePreferences } from "@/stores/preferences"

const RANGE_OPTIONS = [
  { seconds: 60, key: "dashboard.range1m" },
  { seconds: 300, key: "dashboard.range5m" },
] as const
type RangeSeconds = (typeof RANGE_OPTIONS)[number]["seconds"]

export function DashboardPage() {
  const { locale, t } = useI18n()
  const apiBase = usePreferences((state) => state.apiBase)
  const token = usePreferences((state) => state.token)
  const snapshot = useLive((state) => state.snapshot)
  const samples = useLive((state) => state.samples)
  const notices = useLive((state) => state.notices)
  const [range, setRange] = useState<RangeSeconds>(60)
  const [sortBy, setSortBy] = useState<"rate" | "subscribers">("rate")
  const load = useCallback(async () => {
    const options = { apiBase, token }
    const [status, topics, subscriptions] = await Promise.all([
      systemStatus(options),
      listTopics(options),
      listSubscriptions(options),
    ])
    return { status, topics, subscriptions }
  }, [apiBase, token])
  const query = useLoad(load)
  usePolling(query.reload, 5000)
  const topics = query.data?.topics ?? []
  const rates = useTopicRates(query.data?.topics)
  const rate = (topic: string) => rates.get(topic) ?? 0
  const top = [...topics]
    .sort((left, right) =>
      sortBy === "rate"
        ? rate(right.topic) - rate(left.topic) || right.messages - left.messages
        : right.subscribers - left.subscribers
    )
    .slice(0, 10)
  const latestAt = samples.at(-1)?.at ?? 0
  const visible = samples.filter(
    (sample) => sample.at >= latestAt - range * 1000
  )
  const peakReceive = visible.reduce(
    (max, sample) => Math.max(max, sample.receivePerSec),
    0
  )
  const peakSend = visible.reduce(
    (max, sample) => Math.max(max, sample.sendPerSec),
    0
  )
  const connections =
    snapshot?.connections ?? query.data?.status.connections ?? 0
  const sessions = snapshot?.sessions ?? query.data?.status.sessions
  const topicCount = snapshot?.topics ?? topics.length
  const subscriptionCount =
    snapshot?.subscriptions ?? query.data?.subscriptions.length ?? 0
  const retained = topics.filter((topic) => topic.retained).length
  const receive = snapshot?.receive_per_sec ?? 0
  const sent = snapshot?.send_per_sec ?? 0
  const resources = snapshot?.resources ?? query.data?.status.resources
  const throughputConfig = {
    received: { label: t("dashboard.received"), color: "var(--chart-1)" },
    sent: { label: t("dashboard.sent"), color: "var(--chart-2)" },
  } satisfies ChartConfig
  const connectionConfig = {
    connections: { label: t("dashboard.connections"), color: "var(--chart-3)" },
  } satisfies ChartConfig
  const resourceConfig = {
    processCpu: { label: t("dashboard.processCpu"), color: "var(--chart-1)" },
    hostCpu: { label: t("dashboard.hostCpu"), color: "var(--chart-2)" },
  } satisfies ChartConfig

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t("dashboard.title")}
        description={t("dashboard.description")}
        actions={
          <ToggleGroup
            variant="outline"
            spacing={2}
            value={[String(range)]}
            onValueChange={(values) => {
              const next = values[0]
              if (next === "60") {
                setRange(60)
              } else if (next === "300") {
                setRange(300)
              }
            }}
          >
            {RANGE_OPTIONS.map((option) => (
              <ToggleGroupItem
                key={option.seconds}
                value={String(option.seconds)}
              >
                {t(option.key)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        }
      />
      <QueryState loading={query.loading && !query.data} error={query.error}>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <Metric
            icon={UsersIcon}
            tone="success"
            label={t("dashboard.connections")}
            value={formatNumber(connections, locale)}
            hint={
              sessions !== undefined
                ? `${t("dashboard.offlineSessions")} ${formatNumber(Math.max(0, sessions - connections), locale)}`
                : undefined
            }
          />
          <Metric
            icon={WaypointsIcon}
            tone="info"
            label={t("dashboard.topics")}
            value={formatNumber(topicCount, locale)}
            hint={`${t("dashboard.retained")} ${retained}`}
          />
          <Metric
            icon={ActivityIcon}
            tone="primary"
            label={t("dashboard.rate")}
            value={`${formatRate(receive)} / ${formatRate(sent)}`}
            hint={`${t("dashboard.peak")} ${formatRate(peakReceive)} / ${formatRate(peakSend)}`}
          />
          <Metric
            icon={RadioIcon}
            tone="violet"
            label={t("dashboard.subscriptions")}
            value={formatNumber(subscriptionCount, locale)}
          />
          <Metric
            icon={ClockIcon}
            tone="warning"
            label={t("dashboard.uptime")}
            value={formatUptime(
              snapshot?.uptime ?? query.data?.status.uptime ?? 0
            )}
          />
          <Metric
            icon={CpuIcon}
            tone="info"
            label={t("dashboard.processMemory")}
            value={
              resources ? formatBytes(resources.process_memory_bytes) : "—"
            }
            hint={
              resources
                ? `${t("dashboard.processCpu")} ${resources.process_cpu_percent.toFixed(1)}%`
                : undefined
            }
          />
        </div>
      </QueryState>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("dashboard.throughput")}</CardTitle>
            <CardDescription>
              {t("dashboard.received")} / {t("dashboard.sent")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer
              config={throughputConfig}
              className="aspect-auto h-56 w-full"
            >
              <LineChart data={visible}>
                <CartesianGrid vertical={false} />
                <XAxis
                  dataKey="at"
                  tickFormatter={(value: number) => formatClock(value, locale)}
                  minTickGap={24}
                />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Line
                  dataKey="receivePerSec"
                  name="received"
                  stroke="var(--color-received)"
                  dot={false}
                />
                <Line
                  dataKey="sendPerSec"
                  name="sent"
                  stroke="var(--color-sent)"
                  dot={false}
                />
              </LineChart>
            </ChartContainer>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("dashboard.connectionTrend")}</CardTitle>
            <CardDescription>
              {t("dashboard.sessions")}{" "}
              {sessions === undefined ? "—" : formatNumber(sessions, locale)}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer
              config={connectionConfig}
              className="aspect-auto h-56 w-full"
            >
              <AreaChart data={visible}>
                <CartesianGrid vertical={false} />
                <XAxis
                  dataKey="at"
                  tickFormatter={(value: number) => formatClock(value, locale)}
                  minTickGap={24}
                />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Area
                  dataKey="connections"
                  stroke="var(--color-connections)"
                  fill="var(--color-connections)"
                  fillOpacity={0.2}
                />
              </AreaChart>
            </ChartContainer>
          </CardContent>
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("dashboard.resourceChart")}</CardTitle>
            <CardDescription>{t("dashboard.resources")}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {resources ? (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Usage
                    label={t("dashboard.processCpu")}
                    percent={resources.process_cpu_percent}
                  />
                  <Usage
                    label={t("dashboard.hostCpu")}
                    percent={resources.host_cpu_percent}
                  />
                  <Usage
                    label={t("dashboard.processMemory")}
                    percent={
                      (resources.process_memory_bytes /
                        Math.max(1, resources.host_memory_total_bytes)) *
                      100
                    }
                    detail={`${formatBytes(resources.process_memory_bytes)} / ${formatBytes(resources.host_memory_total_bytes)}`}
                  />
                  <Usage
                    label={t("dashboard.hostMemory")}
                    percent={
                      (resources.host_memory_used_bytes /
                        Math.max(1, resources.host_memory_total_bytes)) *
                      100
                    }
                    detail={`${formatBytes(resources.host_memory_used_bytes)} / ${formatBytes(resources.host_memory_total_bytes)}`}
                  />
                </div>
                <ChartContainer
                  config={resourceConfig}
                  className="aspect-auto h-40 w-full"
                >
                  <LineChart data={visible}>
                    <CartesianGrid vertical={false} />
                    <XAxis
                      dataKey="at"
                      tickFormatter={(value: number) =>
                        formatClock(value, locale)
                      }
                      minTickGap={24}
                    />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Line
                      dataKey="hostCpu"
                      name="hostCpu"
                      stroke="var(--color-hostCpu)"
                      dot={false}
                    />
                    <Line
                      dataKey="processCpu"
                      name="processCpu"
                      stroke="var(--color-processCpu)"
                      dot={false}
                    />
                  </LineChart>
                </ChartContainer>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                {t("dashboard.resourceUnavailable")}
              </p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-3">
            <div className="flex flex-col gap-1.5">
              <CardTitle>{t("dashboard.topTopics")}</CardTitle>
              <CardDescription>
                {sortBy === "rate"
                  ? t("dashboard.topicsByRate")
                  : t("dashboard.topicsBySubscribers")}
              </CardDescription>
            </div>
            <ToggleGroup
              variant="outline"
              spacing={2}
              value={[sortBy]}
              onValueChange={(values) => {
                const next = values[0]
                if (next === "rate" || next === "subscribers") {
                  setSortBy(next)
                }
              }}
            >
              <ToggleGroupItem value="rate">
                {t("dashboard.sortRate")}
              </ToggleGroupItem>
              <ToggleGroupItem value="subscribers">
                {t("dashboard.sortSubscribers")}
              </ToggleGroupItem>
            </ToggleGroup>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {top.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t("topics.empty")}
              </p>
            ) : (
              top.map((topic) => (
                <div
                  key={topic.topic}
                  className="flex items-center justify-between gap-3"
                >
                  <span className="truncate font-mono text-xs">
                    {topic.topic}
                  </span>
                  <span className="shrink-0 text-sm text-muted-foreground">
                    {sortBy === "rate"
                      ? `${formatRate(rate(topic.topic))} ${t("dashboard.rateUnit")}`
                      : `${topic.subscribers} ${t("topics.subscribers")}`}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{t("notices.title")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {notices.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("notices.empty")}
            </p>
          ) : (
            notices.slice(0, 10).map((notice) => (
              <p key={notice.id} className="text-sm">
                {t(
                  notice.action === "connected"
                    ? "notices.connected"
                    : "notices.disconnected",
                  { id: notice.client_id }
                )}
              </p>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  )
}

const TONES = {
  primary: "bg-primary/10 text-primary",
  success: "bg-success/12 text-success",
  info: "bg-info/12 text-info",
  warning: "bg-warning/15 text-amber-600 dark:text-warning",
  violet: "bg-chart-3/12 text-chart-3",
} as const

function Metric({
  label,
  value,
  hint,
  icon: Icon,
  tone = "primary",
}: {
  label: string
  value: string
  hint?: string
  icon: ComponentType<{ className?: string }>
  tone?: keyof typeof TONES
}) {
  return (
    <Card className="transition-shadow hover:shadow-sm">
      <CardHeader className="grid-cols-[1fr_auto]">
        <div className="flex min-w-0 flex-col gap-1">
          <CardDescription>{label}</CardDescription>
          <CardTitle className="text-2xl font-semibold tabular-nums">
            {value}
          </CardTitle>
          {hint ? (
            <CardDescription className="tabular-nums">{hint}</CardDescription>
          ) : null}
        </div>
        <div
          className={`flex size-9 items-center justify-center rounded-lg ${TONES[tone]}`}
        >
          <Icon className="size-4.5" />
        </div>
      </CardHeader>
    </Card>
  )
}

function Usage({
  label,
  percent,
  detail,
}: {
  label: string
  percent: number
  detail?: string
}) {
  const bounded = Math.min(
    100,
    Math.max(0, Number.isFinite(percent) ? percent : 0)
  )
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span>{detail ?? `${percent.toFixed(1)}%`}</span>
      </div>
      <div
        className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
        role="presentation"
      >
        <div
          className="h-full rounded-full bg-primary"
          style={{ width: `${bounded}%` }}
        />
      </div>
    </div>
  )
}
