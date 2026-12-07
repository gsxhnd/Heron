import assert from "node:assert/strict"
import test from "node:test"

import {
  apiUrl,
  eventsUrl,
  parseClientNotice,
  parseSnapshot,
} from "./events.ts"
import {
  formatBytes,
  formatPercent,
  formatRate,
  formatUptime,
  protocolLabel,
} from "./format.ts"
import i18n, { catalogKeys } from "./i18n.ts"
import { matchingSubscribers, topicMatches } from "./mqtt.ts"
import {
  actionTypes,
  buildActions,
  buildConditions,
  conditionSummary,
  parseActions,
  parseConditions,
} from "./rules.ts"
import { buildTopicTree, collectBranchPaths } from "./topics.ts"
import { rulePayload } from "./api.ts"

test("formatters should render uptime, rate, bytes, percent, and protocol labels", () => {
  assert.equal(formatUptime(45), "0m 45s")
  assert.equal(formatUptime(3700), "1h 1m")
  assert.equal(formatUptime(90_000), "1d 1h")
  assert.equal(formatRate(1.26), "1.3")
  assert.equal(formatRate(120.4), "120")
  assert.equal(formatBytes(0), "0 B")
  assert.equal(formatBytes(1536), "1.5 KB")
  assert.equal(formatBytes(1024 * 1024), "1.0 MB")
  assert.equal(formatPercent(12.34), "12.3%")
  assert.equal(protocolLabel(4), "3.1.1")
  assert.equal(protocolLabel(5), "5.0")
})

test("locales should expose the same keys", () => {
  assert.deepEqual(catalogKeys("zh-CN"), catalogKeys("en-US"))
  assert.equal(
    i18n.t("notices.connected", { lng: "zh-CN", id: "a" }),
    "a 已连接"
  )
  assert.equal(
    i18n.t("notices.disconnected", { lng: "en-US", id: "a" }),
    "a disconnected"
  )
})

test("topic tree should nest filters and keep retained and message counts on the leaf", () => {
  const tree = buildTopicTree([
    { topic: "sensors/temp", subscribers: 2, retained: true, messages: 12 },
    { topic: "sensors", subscribers: 1, retained: false, messages: 3 },
    { topic: "alerts", subscribers: 0, retained: false, messages: 0 },
  ])
  assert.equal(tree.length, 2)
  const sensors = tree.find((node) => node.name === "sensors")
  assert.ok(sensors)
  assert.equal(sensors.subscribers, 1)
  assert.equal(sensors.messages, 3)
  assert.equal(sensors.children[0]?.path, "sensors/temp")
  assert.equal(sensors.children[0]?.retained, true)
  assert.equal(sensors.children[0]?.subscribers, 2)
  assert.equal(sensors.children[0]?.messages, 12)
  assert.deepEqual(collectBranchPaths(tree), ["sensors"])
})

test("topic matching should follow MQTT wildcard and $ prefix rules", () => {
  assert.equal(topicMatches("sensors/+/temp", "sensors/room1/temp"), true)
  assert.equal(topicMatches("sensors/#", "sensors/room1/temp"), true)
  assert.equal(topicMatches("#", "$SYS/broker/uptime"), false)
  assert.equal(topicMatches("$SYS/#", "$SYS/broker/uptime"), true)
  const subs = [
    { client_id: "c1", topic: "sensors/#", qos: 1 },
    { client_id: "c2", topic: "other/#", qos: 0 },
  ]
  assert.equal(matchingSubscribers(subs, "sensors/a/b").length, 1)
})

test("rule form helpers should round-trip conditions and actions", () => {
  const cond = parseConditions({
    all: [{ field: "payload.temp", op: "gt", value: 30 }],
  })
  assert.ok(cond)
  assert.equal(cond.mode, "all")
  assert.deepEqual(buildConditions(cond), {
    all: [{ field: "payload.temp", op: "gt", value: 30 }],
  })
  assert.equal(
    conditionSummary({ sql: "payload.temp > 30" }),
    "payload.temp > 30"
  )

  const actions = parseActions([
    { type: "log" },
    {
      type: "republish",
      topic: "alerts/${client_id}",
      qos: 1,
      retain: true,
      payload: { ok: true },
    },
  ])
  assert.ok(actions)
  assert.deepEqual(buildActions(actions), [
    { type: "log" },
    {
      type: "republish",
      topic: "alerts/${client_id}",
      qos: 1,
      retain: true,
      payload: { ok: true },
    },
  ])
  assert.deepEqual(actionTypes([{ type: "log" }, { type: "webhook" }]), [
    "log",
    "webhook",
  ])
})

test("event parsers should accept snapshots with optional resources and client notices", () => {
  const snapshot = parseSnapshot({
    type: "snapshot",
    uptime: 1,
    connections: 2,
    sessions: 3,
    messages_received: 4,
    messages_sent: 5,
    receive_per_sec: 1.5,
    send_per_sec: 0,
    topics: 6,
    subscriptions: 7,
    resources: {
      process_cpu_percent: 2.5,
      process_memory_bytes: 1024,
      host_cpu_percent: 15.0,
      host_memory_used_bytes: 4096,
      host_memory_total_bytes: 8192,
    },
  })
  assert.equal(snapshot?.connections, 2)
  assert.equal(snapshot?.resources?.process_memory_bytes, 1024)
  assert.equal(parseSnapshot({ type: "client" }), null)
  const notice = parseClientNotice({
    type: "client",
    action: "connected",
    client_id: "live-1",
    protocol_version: 4,
  })
  assert.equal(notice?.client_id, "live-1")
  assert.equal(
    parseClientNotice({ type: "client", action: "other", client_id: "x" }),
    null
  )
})

test("urls should follow the page origin unless an API base is set", () => {
  assert.equal(apiUrl("/api/v1/clients", ""), "/api/v1/clients")
  assert.equal(
    apiUrl("/health", "http://127.0.0.1:8080/"),
    "http://127.0.0.1:8080/health"
  )
  assert.equal(
    eventsUrl("http://localhost:5173/clients", "", "secret"),
    "ws://localhost:5173/api/v1/events?token=secret"
  )
  assert.equal(
    eventsUrl("http://localhost:5173/", "https://broker.example", ""),
    "wss://broker.example/api/v1/events"
  )
})

test("rule payload should reject actions that are not an array", () => {
  assert.throws(() =>
    rulePayload({
      name: "forward",
      description: "",
      enabled: true,
      priority: 0,
      topic_filter: "a/#",
      conditionsText: "{}",
      actionsText: "{}",
    })
  )
  const body = rulePayload({
    name: "forward",
    description: "",
    enabled: true,
    priority: 1,
    topic_filter: "a/#",
    conditionsText: "",
    actionsText: '[{"type":"log"}]',
  })
  assert.equal(body.conditions, null)
  assert.deepEqual(body.actions, [{ type: "log" }])
})
