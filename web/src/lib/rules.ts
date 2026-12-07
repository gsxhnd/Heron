import type { RuleInput, RuleRecord } from "./types.ts"

/** How a rule decides whether a message matches. */
export type ConditionMode = "always" | "sql" | "all" | "any"

export interface ClauseModel {
  field: string
  op: string
  value: string
}

export interface ConditionModel {
  mode: ConditionMode
  sql: string
  clauses: ClauseModel[]
}

export const OPERATORS = [
  "eq",
  "ne",
  "gt",
  "gte",
  "lt",
  "lte",
  "contains",
] as const

export const ACTION_TYPES = [
  "log",
  "drop",
  "reject",
  "republish",
  "webhook",
  "transform",
] as const

export type ActionType = (typeof ACTION_TYPES)[number]

export interface ActionModel {
  type: ActionType
  /** `republish`: target topic, may contain `${...}` templates. */
  topic: string
  /** `republish`: QoS level. */
  qos: "0" | "1" | "2"
  /** `republish`: store the message as retained. */
  retain: boolean
  /** `republish`, `webhook` and `transform`: JSON payload template. */
  payload: string
  /** `webhook`: http or https URL, may contain `${...}` templates. */
  url: string
}

export const emptyClause = (): ClauseModel => ({
  field: "",
  op: "eq",
  value: "",
})

export const emptyAction = (type: ActionType = "log"): ActionModel => ({
  type,
  topic: "",
  qos: "0",
  retain: false,
  payload: "",
  url: "",
})

export const emptyCondition = (): ConditionModel => ({
  mode: "always",
  sql: "",
  clauses: [],
})

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function valueToText(value: unknown): string {
  if (value === undefined) {
    return ""
  }
  return typeof value === "string" ? value : JSON.stringify(value)
}

function textToValue(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

/**
 * Read stored conditions into the form model. Returns `null` when the shape
 * is not one the form can express, so the caller keeps the raw JSON.
 */
export function parseConditions(value: unknown): ConditionModel | null {
  if (value === null || value === undefined) {
    return emptyCondition()
  }
  if (!isRecord(value)) {
    return null
  }
  const keys = Object.keys(value)
  if (keys.length === 0) {
    return emptyCondition()
  }
  if (keys.length === 1 && keys[0] === "sql") {
    return typeof value.sql === "string"
      ? { mode: "sql", sql: value.sql, clauses: [] }
      : null
  }
  if (keys.length === 1 && (keys[0] === "all" || keys[0] === "any")) {
    const mode = keys[0]
    const items = value[mode]
    if (!Array.isArray(items)) {
      return null
    }
    const clauses: ClauseModel[] = []
    for (const item of items) {
      if (
        !isRecord(item) ||
        typeof item.field !== "string" ||
        typeof item.op !== "string" ||
        !("value" in item)
      ) {
        return null
      }
      clauses.push({
        field: item.field,
        op: item.op,
        value: valueToText(item.value),
      })
    }
    return { mode, sql: "", clauses }
  }
  return null
}

/** Serialise the form model back to the engine's condition object. */
export function buildConditions(model: ConditionModel): unknown {
  if (model.mode === "always") {
    return null
  }
  if (model.mode === "sql") {
    return { sql: model.sql }
  }
  return {
    [model.mode]: model.clauses.map((clause) => ({
      field: clause.field,
      op: clause.op,
      value: textToValue(clause.value),
    })),
  }
}

/**
 * Read stored actions into the form model. Returns `null` when any action
 * uses a type or field the form does not know.
 */
export function parseActions(value: unknown): ActionModel[] | null {
  if (!Array.isArray(value)) {
    return null
  }
  const actions: ActionModel[] = []
  for (const item of value) {
    if (!isRecord(item) || typeof item.type !== "string") {
      return null
    }
    if (!(ACTION_TYPES as readonly string[]).includes(item.type)) {
      return null
    }
    const action = emptyAction(item.type as ActionType)
    if (item.type === "republish") {
      if (item.topic !== undefined && typeof item.topic !== "string") {
        return null
      }
      action.topic = typeof item.topic === "string" ? item.topic : ""
      action.qos = item.qos === 1 ? "1" : item.qos === 2 ? "2" : "0"
      action.retain = item.retain === true
      action.payload = valueToText(item.payload)
    } else if (item.type === "webhook") {
      if (item.url !== undefined && typeof item.url !== "string") {
        return null
      }
      action.url = typeof item.url === "string" ? item.url : ""
      action.payload = valueToText(item.payload)
    } else if (item.type === "transform") {
      action.payload = valueToText(item.payload)
    }
    actions.push(action)
  }
  return actions
}

function parsePayload(text: string, type: ActionType): unknown {
  if (text.trim().length === 0) {
    if (type === "transform") {
      throw new Error("transform payload is required")
    }
    return undefined
  }
  try {
    return JSON.parse(text)
  } catch {
    throw new Error(`${type} payload must be JSON`)
  }
}

/** Serialise the form models into the engine's action array. */
export function buildActions(models: ActionModel[]): unknown[] {
  return models.map((model) => {
    const payload = parsePayload(model.payload, model.type)
    const withPayload = payload === undefined ? {} : { payload }
    switch (model.type) {
      case "republish":
        return {
          type: model.type,
          topic: model.topic,
          qos: Number(model.qos),
          retain: model.retain,
          ...withPayload,
        }
      case "webhook":
        return { type: model.type, url: model.url, ...withPayload }
      case "transform":
        return { type: model.type, payload }
      default:
        return { type: model.type }
    }
  })
}

/** Action type names of a stored rule, for list badges. */
export function actionTypes(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return []
  }
  return value.map((item) =>
    isRecord(item) && typeof item.type === "string" ? item.type : "?"
  )
}

/** Short human-readable summary of stored conditions. */
export function conditionSummary(value: unknown): string {
  if (value === null || value === undefined) {
    return "always"
  }
  if (!isRecord(value)) {
    return "?"
  }
  if (typeof value.sql === "string") {
    return value.sql
  }
  if (Array.isArray(value.all)) {
    return `all (${value.all.length})`
  }
  if (Array.isArray(value.any)) {
    return `any (${value.any.length})`
  }
  return "?"
}

export const emptyInput = (): RuleInput => ({
  name: "",
  description: "",
  enabled: true,
  priority: 0,
  topic_filter: "",
  conditionsText: "",
  actionsText: "[]",
})

/** Form input for an existing rule. */
export function recordToInput(record: RuleRecord): RuleInput {
  return {
    name: record.name,
    description: record.description ?? "",
    enabled: record.enabled,
    priority: record.priority,
    topic_filter: record.topic_filter,
    conditionsText:
      record.conditions === null
        ? ""
        : JSON.stringify(record.conditions, null, 2),
    actionsText: JSON.stringify(record.actions, null, 2),
  }
}
