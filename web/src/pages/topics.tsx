import { useCallback, useMemo, useState } from "react"
import { Link, useSearch } from "@tanstack/react-router"
import {
  ChevronDownIcon,
  ChevronRightIcon,
  CopyIcon,
  SendIcon,
} from "lucide-react"

import { PageHeader, QueryState, SearchField } from "@/components/page"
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { toast } from "@/components/ui/toast"
import {
  getTopic,
  listSubscriptions,
  listTopics,
  publishTopic,
} from "@/lib/api"
import { formatNumber, formatRate } from "@/lib/format"
import { isWildcardFilter, matchingSubscribers } from "@/lib/mqtt"
import {
  buildTopicTree,
  collectBranchPaths,
  type TopicNode,
} from "@/lib/topics"
import { useI18n } from "@/lib/use-i18n"
import { useLoad, usePolling } from "@/lib/use-load"
import { useTopicRates } from "@/lib/use-topic-rates"
import { preferenceRequest, usePreferences } from "@/stores/preferences"

function prettyPayload(text: string): string {
  const trimmed = text.trim()
  if (
    (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
    (trimmed.startsWith("[") && trimmed.endsWith("]"))
  ) {
    try {
      return JSON.stringify(JSON.parse(trimmed), null, 2)
    } catch {
      return text
    }
  }
  return text
}

function formatHex(hex: string): string {
  return hex.replace(/(.{2})(?=.)/g, "$1 ")
}

export function TopicsPage() {
  const { locale, t } = useI18n()
  const search = useSearch({ from: "/topics" })
  const apiBase = usePreferences((state) => state.apiBase)
  const token = usePreferences((state) => state.token)
  const [selection, setSelection] = useState<{
    fromSearch: string | undefined
    topic: string | null
  }>({ fromSearch: search.topic, topic: search.topic ?? null })
  const selected =
    selection.fromSearch === search.topic
      ? selection.topic
      : (search.topic ?? null)
  const setSelected = useCallback(
    (topic: string | null) => {
      setSelection({ fromSearch: search.topic, topic })
    },
    [search.topic]
  )
  const [filterText, setFilterText] = useState("")
  const [retainedOnly, setRetainedOnly] = useState(false)
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set())
  const [payloadView, setPayloadView] = useState<"text" | "hex">("text")
  const [publishOpen, setPublishOpen] = useState(false)
  const [publishInitialTopic, setPublishInitialTopic] = useState("")
  const [clearOpen, setClearOpen] = useState(false)

  const load = useCallback(async () => {
    const options = { apiBase, token }
    const [topics, subscriptions] = await Promise.all([
      listTopics(options),
      listSubscriptions(options),
    ])
    return { topics, subscriptions }
  }, [apiBase, token])

  const query = useLoad(load)
  usePolling(query.reload, 5000)

  const rates = useTopicRates(query.data?.topics)

  const filteredTopics = useMemo(() => {
    const allTopics = query.data?.topics ?? []
    const needle = filterText.trim().toLowerCase()
    return allTopics.filter((item) => {
      if (retainedOnly && !item.retained) {
        return false
      }
      if (needle.length > 0 && !item.topic.toLowerCase().includes(needle)) {
        return false
      }
      return true
    })
  }, [query.data?.topics, filterText, retainedOnly])

  const tree = useMemo(() => buildTopicTree(filteredTopics), [filteredTopics])
  const allBranches = useMemo(() => collectBranchPaths(tree), [tree])

  const detail = useLoad(
    useCallback(async () => {
      if (!selected) {
        return null
      }
      return getTopic(selected, { apiBase, token })
    }, [apiBase, token, selected])
  )

  const matchedSubs = useMemo(() => {
    if (!selected) {
      return []
    }
    const subscriptions = query.data?.subscriptions ?? []
    if (isWildcardFilter(selected)) {
      return subscriptions.filter((sub) => sub.topic === selected)
    }
    return matchingSubscribers(subscriptions, selected)
  }, [selected, query.data?.subscriptions])

  const toggleBranch = useCallback((path: string) => {
    setCollapsed((current) => {
      const next = new Set(current)
      if (next.has(path)) {
        next.delete(path)
      } else {
        next.add(path)
      }
      return next
    })
  }, [])

  const openPublish = (initial: string) => {
    setPublishInitialTopic(initial)
    setPublishOpen(true)
  }

  async function copyPayload(value: string) {
    try {
      await navigator.clipboard.writeText(value)
      toast.add({ title: t("common.copied"), type: "success" })
    } catch {
      toast.add({ title: t("status.error"), type: "error" })
    }
  }

  const effectiveView =
    detail.data && detail.data.payload_text === null ? "hex" : payloadView
  const displayedPayload = detail.data?.retained
    ? effectiveView === "hex"
      ? formatHex(detail.data.payload_hex ?? "")
      : prettyPayload(detail.data.payload_text ?? "")
    : null

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t("topics.title")}
        description={t("topics.description")}
        actions={
          <Button onClick={() => openPublish(selected ?? "")}>
            <SendIcon data-icon="inline-start" />
            {t("topics.publishAny")}
          </Button>
        }
      />
      <div className="flex flex-wrap items-center gap-3">
        <SearchField
          value={filterText}
          placeholder={t("topics.search")}
          onChange={setFilterText}
        />
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex h-8 items-center gap-2 rounded-lg border border-input bg-card px-2.5 text-xs">
            <Switch
              checked={retainedOnly}
              onCheckedChange={(checked) => setRetainedOnly(checked === true)}
            />
            <span>{t("topics.retainedOnly")}</span>
          </label>
          <Button
            variant="outline"
            size="sm"
            disabled={allBranches.length === 0}
            onClick={() => setCollapsed(new Set())}
          >
            {t("topics.expandAll")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={allBranches.length === 0}
            onClick={() => setCollapsed(new Set(allBranches))}
          >
            {t("topics.collapseAll")}
          </Button>
        </div>
      </div>
      <QueryState
        loading={query.loading && !query.data}
        error={query.error}
        empty={filteredTopics.length === 0}
        emptyTitle={t("topics.empty")}
      >
        <div className="grid items-start gap-4 md:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]">
          <Card className="md:sticky md:top-20">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>
                {t("topics.title")} ({filteredTopics.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="max-h-[calc(100vh-19rem)] overflow-y-auto pr-1">
              <ul className="flex flex-col gap-0.5">
                {tree.map((node) => (
                  <TopicBranch
                    key={node.path}
                    node={node}
                    selected={selected}
                    collapsed={collapsed}
                    rates={rates}
                    onToggle={toggleBranch}
                    onSelect={setSelected}
                  />
                ))}
              </ul>
            </CardContent>
          </Card>
          <div className="flex flex-col gap-4">
            <Card>
              <CardHeader>
                <CardTitle
                  className="truncate font-mono text-xs font-medium"
                  title={selected ?? undefined}
                >
                  {selected ?? t("topics.selectHint")}
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-2.5">
                {detail.error ? (
                  <p className="text-sm text-destructive">
                    {detail.error.message}
                  </p>
                ) : selected && detail.data ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline">
                        {t("topics.subscribers")} {detail.data.subscribers}
                      </Badge>
                      <Badge variant="outline">
                        {t("topics.messages")}{" "}
                        {formatNumber(detail.data.messages, locale)}
                      </Badge>
                      {rates.has(selected) ? (
                        <Badge variant="outline">
                          {formatRate(rates.get(selected) ?? 0)}{" "}
                          {t("dashboard.rateUnit")}
                        </Badge>
                      ) : null}
                      {detail.data.retained ? (
                        <Badge>
                          {t("topics.retained")}
                          {detail.data.qos !== null
                            ? ` · QoS ${detail.data.qos}`
                            : ""}
                        </Badge>
                      ) : null}
                    </div>
                    {detail.data.retained ? (
                      <div className="flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-2">
                          <ToggleGroup
                            variant="outline"
                            value={[effectiveView]}
                            onValueChange={(values) => {
                              const next = values[0]
                              if (next === "text" || next === "hex") {
                                setPayloadView(next)
                              }
                            }}
                          >
                            <ToggleGroupItem
                              value="text"
                              disabled={detail.data.payload_text === null}
                            >
                              {t("topics.viewText")}
                            </ToggleGroupItem>
                            <ToggleGroupItem value="hex">
                              {t("topics.viewHex")}
                            </ToggleGroupItem>
                          </ToggleGroup>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              void copyPayload(
                                effectiveView === "hex"
                                  ? (detail.data?.payload_hex ?? "")
                                  : (detail.data?.payload_text ?? "")
                              )
                            }
                          >
                            <CopyIcon data-icon="inline-start" />
                            {t("common.copy")}
                          </Button>
                        </div>
                        {detail.data.payload_text === null ? (
                          <p className="text-xs text-muted-foreground">
                            {t("topics.binary")}
                          </p>
                        ) : null}
                        <pre className="max-h-64 overflow-auto rounded-md border bg-muted/40 p-3 font-mono text-xs break-all whitespace-pre-wrap">
                          {displayedPayload}
                        </pre>
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        {t("topics.noPayload")}
                      </p>
                    )}
                    <div className="flex gap-2">
                      <Button onClick={() => openPublish(selected)}>
                        {t("action.publish")}
                      </Button>
                      <Button
                        variant="outline"
                        disabled={!detail.data.retained}
                        onClick={() => setClearOpen(true)}
                      >
                        {t("action.clearRetained")}
                      </Button>
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {t("topics.selectHint")}
                  </p>
                )}
              </CardContent>
            </Card>
            {selected ? (
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">
                    {t("topics.matchedSubscribers")} ({matchedSubs.length})
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {matchedSubs.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      {t("subscriptions.empty")}
                    </p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-32">
                            {t("subscriptions.client")}
                          </TableHead>
                          <TableHead>{t("subscriptions.topic")}</TableHead>
                          <TableHead className="w-12">
                            {t("subscriptions.qos")}
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {matchedSubs.map((item) => (
                          <TableRow key={`${item.client_id}:${item.topic}`}>
                            <TableCell>
                              <Link
                                to="/clients/$clientId"
                                params={{ clientId: item.client_id }}
                                className="block truncate text-xs underline-offset-4 hover:underline"
                                title={item.client_id}
                              >
                                {item.client_id}
                              </Link>
                            </TableCell>
                            <TableCell className="font-mono text-[11px] break-all whitespace-normal">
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
            ) : null}
          </div>
        </div>
      </QueryState>
      <PublishDialog
        key={`${publishInitialTopic}:${publishOpen ? "1" : "0"}`}
        open={publishOpen}
        initialTopic={publishInitialTopic}
        onOpenChange={setPublishOpen}
        onDone={(publishedTopic) => {
          setSelected(publishedTopic)
          query.reload()
          detail.reload()
        }}
      />
      <AlertDialog open={clearOpen} onOpenChange={setClearOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("topics.clearTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("topics.clearBody", { topic: selected ?? "" })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("action.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!selected) {
                  return
                }
                void publishTopic(
                  selected,
                  { payload: "", qos: 0, retain: true },
                  preferenceRequest()
                )
                  .then(() => {
                    toast.add({
                      title: t("action.clearRetained"),
                      type: "success",
                    })
                    setClearOpen(false)
                    query.reload()
                    detail.reload()
                  })
                  .catch((error: unknown) => {
                    toast.add({
                      title:
                        error instanceof Error
                          ? error.message
                          : t("status.error"),
                      type: "error",
                    })
                  })
              }}
            >
              {t("action.clearRetained")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function TopicBranch({
  node,
  selected,
  collapsed,
  rates,
  onToggle,
  onSelect,
}: {
  node: TopicNode
  selected: string | null
  collapsed: Set<string>
  rates: Map<string, number>
  onToggle: (path: string) => void
  onSelect: (path: string) => void
}) {
  const hasChildren = node.children.length > 0
  const isCollapsed = collapsed.has(node.path)
  const selectable = node.subscribers !== null || node.retained
  const rate = rates.get(node.path)

  return (
    <li className="flex flex-col gap-1">
      <div className="flex items-center gap-1">
        {hasChildren ? (
          <button
            type="button"
            className="flex size-5 shrink-0 items-center justify-center rounded hover:bg-muted"
            aria-label={isCollapsed ? "expand" : "collapse"}
            onClick={() => onToggle(node.path)}
          >
            {isCollapsed ? (
              <ChevronRightIcon className="size-3.5" />
            ) : (
              <ChevronDownIcon className="size-3.5" />
            )}
          </button>
        ) : (
          <span className="size-5 shrink-0" />
        )}
        <button
          type="button"
          className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-xs transition-colors hover:bg-muted/70 aria-current:bg-primary/8 aria-current:text-primary"
          aria-current={selected === node.path ? "true" : undefined}
          onClick={() => {
            if (selectable) {
              onSelect(node.path)
            } else if (hasChildren) {
              onToggle(node.path)
            }
          }}
        >
          <span className="flex min-w-0 items-center gap-1.5">
            {node.name === "#" || node.name === "+" ? (
              <Badge variant="outline" className="shrink-0 font-mono">
                {node.name}
              </Badge>
            ) : (
              <span className="truncate font-mono text-xs">{node.name}</span>
            )}
          </span>
          <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-muted-foreground tabular-nums">
            {rate !== undefined && rate > 0 ? (
              <span className="text-success">{formatRate(rate)}/s</span>
            ) : null}
            {node.subscribers !== null ? (
              <span className="rounded bg-muted px-1.5 py-0.5">
                {node.subscribers}
              </span>
            ) : null}
            {node.retained ? (
              <Badge variant="info" className="h-4 px-1 text-[10px]">
                R
              </Badge>
            ) : null}
          </span>
        </button>
      </div>
      {hasChildren && !isCollapsed ? (
        <ul className="flex flex-col gap-1 pl-4">
          {node.children.map((child) => (
            <TopicBranch
              key={child.path}
              node={child}
              selected={selected}
              collapsed={collapsed}
              rates={rates}
              onToggle={onToggle}
              onSelect={onSelect}
            />
          ))}
        </ul>
      ) : null}
    </li>
  )
}

function PublishDialog({
  open,
  initialTopic,
  onOpenChange,
  onDone,
}: {
  open: boolean
  initialTopic: string
  onOpenChange: (open: boolean) => void
  onDone: (topic: string) => void
}) {
  const { t } = useI18n()
  const [topic, setTopic] = useState(initialTopic)
  const [payload, setPayload] = useState("")
  const [qos, setQos] = useState("0")
  const [retain, setRetain] = useState(false)
  const [error, setError] = useState<string | null>(null)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("topics.publishTitle")}</DialogTitle>
          <DialogDescription>
            {t("topics.publishDescription")}
          </DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <Field data-invalid={error !== null || undefined}>
            <FieldLabel htmlFor="publish-topic">
              {t("topics.topicName")}
            </FieldLabel>
            <Input
              id="publish-topic"
              value={topic}
              placeholder="sensors/room-1/temperature"
              aria-invalid={error !== null || undefined}
              onChange={(event) => {
                setError(null)
                setTopic(event.target.value)
              }}
            />
            {error ? <FieldError>{error}</FieldError> : null}
          </Field>
          <Field>
            <FieldLabel htmlFor="payload">{t("topics.payload")}</FieldLabel>
            <Textarea
              id="payload"
              value={payload}
              onChange={(event) => setPayload(event.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel>{t("subscriptions.qos")}</FieldLabel>
            <ToggleGroup
              variant="outline"
              value={[qos]}
              onValueChange={(values) => values[0] && setQos(values[0])}
            >
              <ToggleGroupItem value="0">0</ToggleGroupItem>
              <ToggleGroupItem value="1">1</ToggleGroupItem>
              <ToggleGroupItem value="2">2</ToggleGroupItem>
            </ToggleGroup>
          </Field>
          <Field orientation="horizontal">
            <Switch
              id="retain"
              checked={retain}
              onCheckedChange={(checked) => setRetain(checked === true)}
            />
            <FieldLabel htmlFor="retain">{t("topics.retained")}</FieldLabel>
          </Field>
        </FieldGroup>
        <DialogFooter>
          <Button
            onClick={() => {
              const target = topic.trim()
              if (
                target.length === 0 ||
                target.includes("+") ||
                target.includes("#")
              ) {
                setError(t("topics.invalidTopic"))
                return
              }
              void publishTopic(
                target,
                { payload, qos: Number(qos), retain },
                preferenceRequest()
              )
                .then(() => {
                  toast.add({ title: t("action.publish"), type: "success" })
                  setPayload("")
                  onOpenChange(false)
                  onDone(target)
                })
                .catch((caught: unknown) => {
                  const message =
                    caught instanceof Error ? caught.message : t("status.error")
                  setError(message)
                  toast.add({ title: message, type: "error" })
                })
            }}
          >
            {t("action.publish")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
