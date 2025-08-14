export function monthStart(date) {
  const d = new Date(date)
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1))
}

export function nextMonth(date) {
  const d = new Date(date)
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth()+1, 1))
}

export function currentMonthRange(ref = new Date()) {
  const start = monthStart(ref);
  const end = nextMonth(start);
  return { start, end };
}

export function lastMonthRange(ref = new Date()) {
  const end = monthStart(ref);
  const start = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - 1, 1));
  return { start, end };
}

// Ciclo de tarjeta dada la fecha de corte (1–31) respecto a hoy
export function cardCycleFor(cutoffDay, ref = new Date()) {
  const y = ref.getUTCFullYear(), m = ref.getUTCMonth();
  const thisCutoff = new Date(Date.UTC(y, m, Math.min(cutoffDay, 28)));
  let periodEnd = ref < thisCutoff
    ? new Date(Date.UTC(y, m - 1, Math.min(cutoffDay, 28)))
    : thisCutoff;
  const prevCutoff = new Date(Date.UTC(periodEnd.getUTCFullYear(), periodEnd.getUTCMonth() - 1, Math.min(cutoffDay, 28)));
  const periodStart = new Date(Date.UTC(prevCutoff.getUTCFullYear(), prevCutoff.getUTCMonth(), prevCutoff.getUTCDate() + 1));
  return { start: periodStart, end: periodEnd };
}