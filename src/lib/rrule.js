export function* iterateMonthlyByDay(startISO, byMonthDay, untilISO) {
  const start = new Date(startISO)
  const until = untilISO ? new Date(untilISO) : null
  let y = start.getUTCFullYear(), m = start.getUTCMonth()
  while (true) {
    const d = new Date(Date.UTC(y, m, Math.min(byMonthDay, 28)))
    if (d < start) { m++; continue }
    if (until && d > until) break
    yield d
    m++
  }
}