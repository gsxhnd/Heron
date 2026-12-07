import { useEffect, useRef, useState } from "react"

import type { TopicRecord } from "./types.ts"

/**
 * Messages per second for every topic filter, derived from consecutive
 * `GET /api/v1/topics` responses. The first response only establishes a
 * baseline, so rates stay empty until the second one arrives.
 */
export function useTopicRates(
  topics: TopicRecord[] | undefined
): Map<string, number> {
  const previous = useRef<{ at: number; counts: Map<string, number> } | null>(
    null
  )
  const [rates, setRates] = useState<Map<string, number>>(() => new Map())

  useEffect(() => {
    if (!topics) {
      return
    }
    const now = Date.now()
    const counts = new Map(topics.map((topic) => [topic.topic, topic.messages]))
    const last = previous.current
    previous.current = { at: now, counts }
    if (!last) {
      return
    }
    const elapsed = (now - last.at) / 1000
    if (elapsed < 0.2) {
      return
    }
    const next = new Map<string, number>()
    for (const [topic, count] of counts) {
      const before = last.counts.get(topic)
      if (before !== undefined) {
        next.set(topic, Math.max(0, count - before) / elapsed)
      }
    }
    setRates(next)
  }, [topics])

  return rates
}
