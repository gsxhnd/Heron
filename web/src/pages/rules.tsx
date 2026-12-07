import { useCallback, useMemo, useState } from "react"
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react"

import {
  PageHeader,
  QueryState,
  SearchField,
  TableSurface,
} from "@/components/page"
import { Alert, AlertDescription } from "@/components/ui/alert"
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
  FieldDescription,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { toast } from "@/components/ui/toast"
import {
  ApiError,
  createRule,
  deleteRule,
  listRules,
  updateRule,
} from "@/lib/api"
import {
  ACTION_TYPES,
  OPERATORS,
  actionTypes,
  buildActions,
  buildConditions,
  conditionSummary,
  emptyAction,
  emptyClause,
  emptyCondition,
  emptyInput,
  parseActions,
  parseConditions,
  recordToInput,
  type ActionModel,
  type ActionType,
  type ConditionMode,
  type ConditionModel,
} from "@/lib/rules"
import type { RuleInput, RuleRecord } from "@/lib/types"
import { useI18n } from "@/lib/use-i18n"
import { useLoad } from "@/lib/use-load"
import { preferenceRequest, usePreferences } from "@/stores/preferences"

export function RulesPage() {
  const { t } = useI18n()
  const apiBase = usePreferences((state) => state.apiBase)
  const token = usePreferences((state) => state.token)
  const [editing, setEditing] = useState<RuleRecord | null | "new">(null)
  const [removeId, setRemoveId] = useState<number | null>(null)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [togglingId, setTogglingId] = useState<number | null>(null)

  const load = useCallback(
    () => listRules({ apiBase, token }),
    [apiBase, token]
  )
  const query = useLoad(load)

  const filtered = useMemo(() => {
    const rules = query.data?.rules ?? []
    const needle = search.trim().toLowerCase()
    return rules.filter((rule) => {
      if (statusFilter === "enabled" && !rule.enabled) {
        return false
      }
      if (statusFilter === "disabled" && rule.enabled) {
        return false
      }
      if (
        needle.length > 0 &&
        !rule.name.toLowerCase().includes(needle) &&
        !rule.topic_filter.toLowerCase().includes(needle)
      ) {
        return false
      }
      return true
    })
  }, [query.data?.rules, search, statusFilter])

  async function toggleEnabled(rule: RuleRecord, enabled: boolean) {
    setTogglingId(rule.id)
    try {
      const input = recordToInput(rule)
      input.enabled = enabled
      await updateRule(rule.id, input, preferenceRequest())
      toast.add({
        title: enabled ? t("rules.enabled") : t("rules.disabled"),
        type: "success",
      })
      query.reload()
    } catch (error) {
      toast.add({
        title: error instanceof Error ? error.message : t("status.error"),
        type: "error",
      })
    } finally {
      setTogglingId(null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t("rules.title")}
        description={t("rules.description")}
        actions={
          <Button onClick={() => setEditing("new")}>
            <PlusIcon data-icon="inline-start" />
            {t("action.create")}
          </Button>
        }
      />
      <Alert>
        <AlertDescription>{t("rules.engine")}</AlertDescription>
      </Alert>
      <div className="flex flex-wrap items-center gap-3">
        <SearchField
          value={search}
          placeholder={t("rules.search")}
          onChange={setSearch}
        />
        <ToggleGroup
          variant="outline"
          spacing={2}
          value={[statusFilter]}
          onValueChange={(values) => {
            const next = values[0]
            if (next) {
              setStatusFilter(next)
            }
          }}
        >
          <ToggleGroupItem value="all">{t("clients.all")}</ToggleGroupItem>
          <ToggleGroupItem value="enabled">
            {t("rules.enabled")}
          </ToggleGroupItem>
          <ToggleGroupItem value="disabled">
            {t("rules.disabled")}
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
      <QueryState
        loading={query.loading && !query.data}
        error={query.error}
        empty={filtered.length === 0}
        emptyTitle={t("rules.empty")}
      >
        <TableSurface>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("rules.name")}</TableHead>
                <TableHead>{t("rules.topicFilter")}</TableHead>
                <TableHead className="hidden xl:table-cell">
                  {t("rules.conditionColumn")}
                </TableHead>
                <TableHead>{t("rules.actionsColumn")}</TableHead>
                <TableHead className="hidden w-16 text-right xl:table-cell">
                  {t("rules.priority")}
                </TableHead>
                <TableHead className="hidden w-20 text-center xl:table-cell">
                  {t("rules.enabled")}
                </TableHead>
                <TableHead className="sticky right-0 w-20 bg-muted/45" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((rule) => {
                const actions = actionTypes(rule.actions)
                return (
                  <TableRow key={rule.id}>
                    <TableCell className="max-w-56 whitespace-normal">
                      <div className="flex min-w-0 flex-col">
                        <span
                          className="truncate font-medium"
                          title={rule.name}
                        >
                          {rule.name}
                        </span>
                        <span className="flex flex-wrap items-center gap-1.5">
                          <Badge
                            variant={rule.enabled ? "success" : "outline"}
                            className="h-4 px-1.5 text-[10px] xl:hidden"
                          >
                            {rule.enabled
                              ? t("rules.enabled")
                              : t("rules.disabled")}
                          </Badge>
                          <span className="font-mono text-[10px] text-muted-foreground xl:hidden">
                            P{rule.priority}
                          </span>
                          {rule.description ? (
                            <span className="line-clamp-1 text-xs text-muted-foreground">
                              {rule.description}
                            </span>
                          ) : null}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell
                      className="max-w-44 truncate font-mono text-xs"
                      title={rule.topic_filter}
                    >
                      {rule.topic_filter}
                    </TableCell>
                    <TableCell className="hidden max-w-40 truncate font-mono text-xs text-muted-foreground xl:table-cell">
                      {conditionSummary(rule.conditions)}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-nowrap items-center gap-1">
                        {actions.length === 0 ? (
                          <span className="text-xs text-muted-foreground">
                            —
                          </span>
                        ) : (
                          actions.map((kind, index) => (
                            <Badge
                              key={`${kind}-${index}`}
                              className="h-5"
                              variant={
                                kind === "drop" || kind === "reject"
                                  ? "destructive"
                                  : kind === "republish" || kind === "webhook"
                                    ? "info"
                                    : "secondary"
                              }
                            >
                              {kind}
                            </Badge>
                          ))
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="hidden text-right tabular-nums xl:table-cell">
                      {rule.priority}
                    </TableCell>
                    <TableCell className="hidden text-center xl:table-cell">
                      <Switch
                        aria-label={rule.name}
                        checked={rule.enabled}
                        disabled={togglingId === rule.id}
                        onCheckedChange={(checked) =>
                          void toggleEnabled(rule, checked === true)
                        }
                      />
                    </TableCell>
                    <TableCell className="sticky right-0 bg-card shadow-[-8px_0_8px_-8px_rgba(0,0,0,0.06)]">
                      <div className="flex justify-end gap-1.5">
                        <Button
                          variant="outline"
                          size="icon-sm"
                          aria-label={t("action.edit")}
                          title={t("action.edit")}
                          onClick={() => setEditing(rule)}
                        >
                          <PencilIcon />
                        </Button>
                        <Button
                          variant="destructive"
                          size="icon-sm"
                          aria-label={t("action.delete")}
                          title={t("action.delete")}
                          onClick={() => setRemoveId(rule.id)}
                        >
                          <Trash2Icon />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </TableSurface>
      </QueryState>
      <RuleDialog
        editing={editing}
        onOpenChange={(open) => {
          if (!open) {
            setEditing(null)
          }
        }}
        onDone={() => {
          setEditing(null)
          query.reload()
        }}
      />
      <AlertDialog
        open={removeId !== null}
        onOpenChange={(open) => !open && setRemoveId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("rules.deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("rules.deleteBody")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("action.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (removeId === null) {
                  return
                }
                void deleteRule(removeId, preferenceRequest())
                  .then(() => {
                    toast.add({ title: t("action.delete"), type: "success" })
                    setRemoveId(null)
                    query.reload()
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
              {t("action.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function RuleDialog({
  editing,
  onOpenChange,
  onDone,
}: {
  editing: RuleRecord | "new" | null
  onOpenChange: (open: boolean) => void
  onDone: () => void
}) {
  if (!editing) {
    return null
  }
  const formKey = editing === "new" ? "new" : String(editing.id)
  return (
    <RuleForm
      key={formKey}
      editing={editing}
      onOpenChange={onOpenChange}
      onDone={onDone}
    />
  )
}

function initialEditorState(editing: RuleRecord | "new"): {
  input: RuleInput
  condition: ConditionModel
  actions: ActionModel[]
  mode: "visual" | "json"
} {
  if (editing === "new") {
    return {
      input: emptyInput(),
      condition: emptyCondition(),
      actions: [emptyAction("log")],
      mode: "visual",
    }
  }
  const input = recordToInput(editing)
  const parsedCond = parseConditions(editing.conditions)
  const parsedActions = parseActions(editing.actions)
  if (parsedCond && parsedActions) {
    return {
      input,
      condition: parsedCond,
      actions: parsedActions,
      mode: "visual",
    }
  }
  return {
    input,
    condition: parsedCond ?? emptyCondition(),
    actions: parsedActions ?? [],
    mode: "json",
  }
}

function RuleForm({
  editing,
  onOpenChange,
  onDone,
}: {
  editing: RuleRecord | "new"
  onOpenChange: (open: boolean) => void
  onDone: () => void
}) {
  const { t } = useI18n()
  const initial = useMemo(() => initialEditorState(editing), [editing])
  const [form, setForm] = useState<RuleInput>(initial.input)
  const [condition, setCondition] = useState<ConditionModel>(initial.condition)
  const [actions, setActions] = useState<ActionModel[]>(initial.actions)
  const [editorMode, setEditorMode] = useState<"visual" | "json">(initial.mode)
  const [errorText, setErrorText] = useState<string | null>(null)
  const sourceId = editing === "new" ? 0 : editing.id

  function switchMode(next: string) {
    if (next !== "visual" && next !== "json") {
      return
    }
    if (next === editorMode) {
      return
    }
    setErrorText(null)
    if (next === "json") {
      try {
        const condObj = buildConditions(condition)
        const actionsArr = buildActions(actions)
        setForm((current) => ({
          ...current,
          conditionsText:
            condObj === null ? "" : JSON.stringify(condObj, null, 2),
          actionsText: JSON.stringify(actionsArr, null, 2),
        }))
        setEditorMode("json")
      } catch (err) {
        setErrorText(
          err instanceof Error ? err.message : t("rules.invalidJson")
        )
      }
      return
    }
    try {
      const condObj =
        form.conditionsText.trim().length === 0
          ? null
          : JSON.parse(form.conditionsText)
      const actionsObj = JSON.parse(form.actionsText)
      const parsedCond = parseConditions(condObj)
      const parsedActions = parseActions(actionsObj)
      if (!parsedCond || !parsedActions) {
        setErrorText(t("rules.jsonOnlyWarning"))
        return
      }
      setCondition(parsedCond)
      setActions(parsedActions)
      setEditorMode("visual")
    } catch {
      setErrorText(t("rules.invalidJson"))
    }
  }

  function handleSave() {
    setErrorText(null)
    let payload: RuleInput
    if (editorMode === "visual") {
      try {
        const condObj = buildConditions(condition)
        const actionsArr = buildActions(actions)
        payload = {
          ...form,
          conditionsText: condObj === null ? "" : JSON.stringify(condObj),
          actionsText: JSON.stringify(actionsArr),
        }
      } catch (err) {
        setErrorText(
          err instanceof Error ? err.message : t("rules.invalidJson")
        )
        return
      }
    } else {
      payload = form
    }

    const save =
      editing === "new"
        ? createRule(payload, preferenceRequest())
        : updateRule(sourceId, payload, preferenceRequest())
    void save
      .then(() => {
        toast.add({ title: t("action.save"), type: "success" })
        onDone()
      })
      .catch((error: unknown) => {
        const message =
          error instanceof ApiError || error instanceof Error
            ? error.message
            : t("status.error")
        setErrorText(message)
        toast.add({ title: message, type: "error" })
      })
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {editing === "new" ? t("action.create") : t("action.edit")}
          </DialogTitle>
          <DialogDescription>{t("rules.engine")}</DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="rule-name">{t("rules.name")}</FieldLabel>
              <Input
                id="rule-name"
                value={form.name}
                onChange={(event) =>
                  setForm({ ...form, name: event.target.value })
                }
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="rule-priority">
                {t("rules.priority")}
              </FieldLabel>
              <Input
                id="rule-priority"
                type="number"
                value={form.priority}
                onChange={(event) =>
                  setForm({ ...form, priority: Number(event.target.value) })
                }
              />
            </Field>
          </div>
          <Field>
            <FieldLabel htmlFor="rule-filter">
              {t("rules.topicFilter")}
            </FieldLabel>
            <Input
              id="rule-filter"
              value={form.topic_filter}
              placeholder="sensors/# 或 $events/client_connected"
              onChange={(event) =>
                setForm({ ...form, topic_filter: event.target.value })
              }
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="rule-description">
              {t("rules.descriptionField")}
            </FieldLabel>
            <Input
              id="rule-description"
              value={form.description}
              onChange={(event) =>
                setForm({ ...form, description: event.target.value })
              }
            />
          </Field>
          <Field orientation="horizontal">
            <Switch
              id="rule-enabled"
              checked={form.enabled}
              onCheckedChange={(checked) =>
                setForm({ ...form, enabled: checked === true })
              }
            />
            <FieldLabel htmlFor="rule-enabled">{t("rules.enabled")}</FieldLabel>
          </Field>
          <Tabs value={editorMode} onValueChange={switchMode}>
            <TabsList>
              <TabsTrigger value="visual">{t("rules.modeVisual")}</TabsTrigger>
              <TabsTrigger value="json">{t("rules.modeJson")}</TabsTrigger>
            </TabsList>
            <TabsContent value="visual" className="flex flex-col gap-4 pt-3">
              <div className="flex flex-col gap-2">
                <FieldLabel>{t("rules.conditionColumn")}</FieldLabel>
                <ToggleGroup
                  variant="outline"
                  spacing={2}
                  value={[condition.mode]}
                  onValueChange={(values) => {
                    const next = values[0] as ConditionMode | undefined
                    if (!next) {
                      return
                    }
                    setCondition((current) => ({
                      ...current,
                      mode: next,
                      clauses:
                        (next === "all" || next === "any") &&
                        current.clauses.length === 0
                          ? [emptyClause()]
                          : current.clauses,
                    }))
                  }}
                >
                  <ToggleGroupItem value="always">
                    {t("rules.condAlways")}
                  </ToggleGroupItem>
                  <ToggleGroupItem value="sql">SQL</ToggleGroupItem>
                  <ToggleGroupItem value="all">
                    {t("rules.condAll")}
                  </ToggleGroupItem>
                  <ToggleGroupItem value="any">
                    {t("rules.condAny")}
                  </ToggleGroupItem>
                </ToggleGroup>
                {condition.mode === "sql" ? (
                  <Input
                    value={condition.sql}
                    placeholder='payload.temp > 30 AND client_id = "sensor-1"'
                    onChange={(event) =>
                      setCondition({ ...condition, sql: event.target.value })
                    }
                  />
                ) : null}
                {condition.mode === "all" || condition.mode === "any" ? (
                  <div className="flex flex-col gap-2">
                    {condition.clauses.map((clause, index) => (
                      <div key={index} className="flex items-center gap-2">
                        <Input
                          value={clause.field}
                          placeholder={t("rules.clauseField")}
                          onChange={(event) => {
                            const next = [...condition.clauses]
                            next[index] = {
                              ...clause,
                              field: event.target.value,
                            }
                            setCondition({ ...condition, clauses: next })
                          }}
                        />
                        <select
                          className="h-9 rounded-md border bg-background px-2 text-sm"
                          value={clause.op}
                          aria-label={t("rules.clauseOp")}
                          onChange={(event) => {
                            const next = [...condition.clauses]
                            next[index] = { ...clause, op: event.target.value }
                            setCondition({ ...condition, clauses: next })
                          }}
                        >
                          {OPERATORS.map((op) => (
                            <option key={op} value={op}>
                              {op}
                            </option>
                          ))}
                        </select>
                        <Input
                          value={clause.value}
                          placeholder={t("rules.clauseValue")}
                          onChange={(event) => {
                            const next = [...condition.clauses]
                            next[index] = {
                              ...clause,
                              value: event.target.value,
                            }
                            setCondition({ ...condition, clauses: next })
                          }}
                        />
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={t("action.delete")}
                          onClick={() =>
                            setCondition({
                              ...condition,
                              clauses: condition.clauses.filter(
                                (_, idx) => idx !== index
                              ),
                            })
                          }
                        >
                          <Trash2Icon />
                        </Button>
                      </div>
                    ))}
                    <div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setCondition({
                            ...condition,
                            clauses: [...condition.clauses, emptyClause()],
                          })
                        }
                      >
                        <PlusIcon data-icon="inline-start" />
                        {t("rules.addClause")}
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <FieldLabel>{t("rules.actionsColumn")}</FieldLabel>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setActions([...actions, emptyAction("log")])}
                  >
                    <PlusIcon data-icon="inline-start" />
                    {t("rules.addAction")}
                  </Button>
                </div>
                {actions.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    {t("rules.noActions")}
                  </p>
                ) : null}
                {actions.map((action, index) => (
                  <div
                    key={index}
                    className="flex flex-col gap-2 rounded-md border p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <select
                        className="h-9 rounded-md border bg-background px-2 text-sm"
                        value={action.type}
                        aria-label={t("rules.actionType")}
                        onChange={(event) => {
                          const next = [...actions]
                          next[index] = emptyAction(
                            event.target.value as ActionType
                          )
                          setActions(next)
                        }}
                      >
                        {ACTION_TYPES.map((kind) => (
                          <option key={kind} value={kind}>
                            {kind}
                          </option>
                        ))}
                      </select>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={t("action.delete")}
                        onClick={() =>
                          setActions(actions.filter((_, idx) => idx !== index))
                        }
                      >
                        <Trash2Icon />
                      </Button>
                    </div>
                    {action.type === "republish" ? (
                      <div className="flex flex-col gap-2">
                        <Input
                          value={action.topic}
                          placeholder={t("rules.actionTopic")}
                          onChange={(event) => {
                            const next = [...actions]
                            next[index] = {
                              ...action,
                              topic: event.target.value,
                            }
                            setActions(next)
                          }}
                        />
                        <div className="flex flex-wrap items-center gap-3">
                          <ToggleGroup
                            variant="outline"
                            value={[action.qos]}
                            onValueChange={(values) => {
                              const nextQos = values[0]
                              if (
                                nextQos === "0" ||
                                nextQos === "1" ||
                                nextQos === "2"
                              ) {
                                const next = [...actions]
                                next[index] = { ...action, qos: nextQos }
                                setActions(next)
                              }
                            }}
                          >
                            <ToggleGroupItem value="0">QoS 0</ToggleGroupItem>
                            <ToggleGroupItem value="1">QoS 1</ToggleGroupItem>
                            <ToggleGroupItem value="2">QoS 2</ToggleGroupItem>
                          </ToggleGroup>
                          <label className="flex items-center gap-2 text-sm">
                            <Switch
                              checked={action.retain}
                              onCheckedChange={(checked) => {
                                const next = [...actions]
                                next[index] = {
                                  ...action,
                                  retain: checked === true,
                                }
                                setActions(next)
                              }}
                            />
                            <span>{t("topics.retained")}</span>
                          </label>
                        </div>
                        <Textarea
                          value={action.payload}
                          placeholder={t("rules.actionPayloadOptional")}
                          rows={2}
                          onChange={(event) => {
                            const next = [...actions]
                            next[index] = {
                              ...action,
                              payload: event.target.value,
                            }
                            setActions(next)
                          }}
                        />
                      </div>
                    ) : null}
                    {action.type === "webhook" ? (
                      <div className="flex flex-col gap-2">
                        <Input
                          value={action.url}
                          placeholder="https://example.com/hook"
                          onChange={(event) => {
                            const next = [...actions]
                            next[index] = { ...action, url: event.target.value }
                            setActions(next)
                          }}
                        />
                        <Textarea
                          value={action.payload}
                          placeholder={t("rules.actionPayloadOptional")}
                          rows={2}
                          onChange={(event) => {
                            const next = [...actions]
                            next[index] = {
                              ...action,
                              payload: event.target.value,
                            }
                            setActions(next)
                          }}
                        />
                      </div>
                    ) : null}
                    {action.type === "transform" ? (
                      <Textarea
                        value={action.payload}
                        placeholder='{"temp": "${payload.temp}", "from": "${client_id}"}'
                        rows={2}
                        onChange={(event) => {
                          const next = [...actions]
                          next[index] = {
                            ...action,
                            payload: event.target.value,
                          }
                          setActions(next)
                        }}
                      />
                    ) : null}
                  </div>
                ))}
              </div>
            </TabsContent>
            <TabsContent value="json" className="flex flex-col gap-3 pt-3">
              <Field>
                <FieldLabel htmlFor="rule-conditions">
                  {t("rules.conditions")}
                </FieldLabel>
                <Textarea
                  id="rule-conditions"
                  value={form.conditionsText}
                  rows={4}
                  onChange={(event) =>
                    setForm({ ...form, conditionsText: event.target.value })
                  }
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="rule-actions">
                  {t("rules.actions")}
                </FieldLabel>
                <Textarea
                  id="rule-actions"
                  value={form.actionsText}
                  rows={5}
                  onChange={(event) =>
                    setForm({ ...form, actionsText: event.target.value })
                  }
                />
                <FieldDescription>{t("rules.engine")}</FieldDescription>
              </Field>
            </TabsContent>
          </Tabs>
          {errorText ? <FieldError>{errorText}</FieldError> : null}
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("action.cancel")}
          </Button>
          <Button onClick={handleSave}>{t("action.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
