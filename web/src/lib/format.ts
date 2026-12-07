export function formatUptime(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds))
  const days = Math.floor(whole / 86_400)
  const hours = Math.floor((whole % 86_400) / 3_600)
  const minutes = Math.floor((whole % 3_600) / 60)
  const rest = whole % 60
  if (days > 0) {
    return `${days}d ${hours}h`
  }
  if (hours > 0) {
    return `${hours}h ${minutes}m`
  }
  return `${minutes}m ${rest}s`
}

export function formatRate(value: number): string {
  if (!Number.isFinite(value)) {
    return "0"
  }
  if (value >= 100) {
    return Math.round(value).toString()
  }
  return value.toFixed(1)
}

export function protocolLabel(level: number): string {
  if (level === 4) {
    return "3.1.1"
  }
  if (level === 5) {
    return "5.0"
  }
  return String(level)
}

export function formatNumber(value: number, locale = "en-US"): string {
  if (!Number.isFinite(value)) {
    return "0"
  }
  return Math.round(value).toLocaleString(locale)
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "0 B"
  }
  const units = ["B", "KB", "MB", "GB", "TB"]
  const exponent = Math.min(
    units.length - 1,
    Math.floor(Math.log(bytes) / Math.log(1024))
  )
  const scaled = bytes / 1024 ** exponent
  return `${scaled >= 100 || exponent === 0 ? Math.round(scaled) : scaled.toFixed(1)} ${units[exponent]}`
}

export function formatPercent(value: number): string {
  if (!Number.isFinite(value)) {
    return "0%"
  }
  return `${value >= 100 ? Math.round(value) : value.toFixed(1)}%`
}

export function formatClock(value: number, locale: string): string {
  return new Date(value).toLocaleTimeString(locale, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  })
}

/** Time only, for dense table cells; pair it with the full value in a title. */
export function formatTime(value: string | null, locale: string): string {
  if (!value) {
    return "—"
  }
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    return value
  }
  return parsed.toLocaleTimeString(locale, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  })
}

export function formatTimestamp(value: string | null, locale: string): string {
  if (!value) {
    return "—"
  }
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    return value
  }
  return parsed.toLocaleString(locale)
}
