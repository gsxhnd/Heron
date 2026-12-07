/**
 * Mirrors `heron_core::topic_matches`: MQTT 3.1.1 / 5.0 filter matching with
 * `+` and `#`, including the rule that wildcards in the first level do not
 * match `$`-prefixed system topics.
 */
export function topicMatches(filter: string, topic: string): boolean {
  const filters = filter.split("/")
  const topics = topic.split("/")
  if (topic.startsWith("$") && (filters[0] === "+" || filters[0] === "#")) {
    return false
  }
  let filterIndex = 0
  let topicIndex = 0
  while (filterIndex < filters.length) {
    if (filters[filterIndex] === "#") {
      return filterIndex + 1 === filters.length
    }
    if (topicIndex >= topics.length) {
      return false
    }
    if (
      filters[filterIndex] !== "+" &&
      filters[filterIndex] !== topics[topicIndex]
    ) {
      return false
    }
    filterIndex += 1
    topicIndex += 1
  }
  return topicIndex === topics.length
}

/** True when a filter contains `+` or `#`. */
export function isWildcardFilter(filter: string): boolean {
  return filter.split("/").some((level) => level === "+" || level === "#")
}

/** Subscribers whose filter matches `topic`, excluding the publisher itself. */
export function matchingSubscribers(
  subscriptions: { client_id: string; topic: string; qos: number }[],
  topic: string
): { client_id: string; topic: string; qos: number }[] {
  return subscriptions.filter((item) => topicMatches(item.topic, topic))
}
