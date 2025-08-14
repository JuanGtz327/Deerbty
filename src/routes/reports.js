import { Router } from 'express';
import { prisma } from '../prisma.js';
import { z } from 'zod';
import { currentMonthRange, lastMonthRange, cardCycleFor } from '../lib/dates.js';

export const reports = Router();

// Actividad de una tarjeta en un rango (compras y pagos)
reports.get('/card-activity', async (req, res) => {
  try {
    const q = z.object({
      cardAccountId: z.uuid(),
      from: z.preprocess(
        (val) => (typeof val === "string" ? new Date(val) : val),
        z.date().optional()
      ),
      to: z.preprocess(
        (val) => (typeof val === "string" ? new Date(val) : val),
        z.date().optional()
      ),
      cutoffDay: z.coerce.number().int().min(1).max(31).optional(),
    }).parse(req.query);

    let start, end;
    if (q.from && q.to) { start = new Date(q.from); end = new Date(q.to); }
    else if (q.cutoffDay) { const r = cardCycleFor(q.cutoffDay); start = r.start; end = r.end; }
    else { const r = currentMonthRange(); start = r.start; end = new Date(r.end.getTime() - 1); }

    const journals = await prisma.journal.findMany({
      where: { bookedAt: { gte: start, lte: end }, entries: { some: { accountId: q.cardAccountId } } },
      include: { entries: true, merchant: true },
      orderBy: { bookedAt: 'asc' }
    });

    console.log(journals);


    let chargesMinor = 0, paymentsMinor = 0;
    for (const j of journals) {
      for (const e of j.entries) {
        if (e.accountId === q.cardAccountId) {
          if (e.amountMinor < 0) chargesMinor += -e.amountMinor; // compras/cargos
          else paymentsMinor += e.amountMinor;                    // pagos/abonos
        }
      }
    }
    res.json({ range: { from: start, to: end }, chargesMinor, paymentsMinor, netMinor: chargesMinor - paymentsMinor, items: journals });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// Gastos por categoría (EXPENSE) en un rango (mes actual/anterior o manual)
reports.get('/spend-by-category', async (req, res) => {
  try {
    const q = z.object({
      userId: z.uuid(),
      from: z.preprocess(
        (val) => (typeof val === "string" ? new Date(val) : val),
        z.date().optional()
      ),
      to: z.preprocess(
        (val) => (typeof val === "string" ? new Date(val) : val),
        z.date().optional()
      ),
      preset: z.enum(['current_month', 'last_month']).optional(),
    }).parse(req.query);

    let start, end;
    if (q.preset === 'current_month') { const r = currentMonthRange(); start = r.start; end = new Date(r.end.getTime() - 1); }
    else if (q.preset === 'last_month') { const r = lastMonthRange(); start = r.start; end = new Date(r.end.getTime() - 1); }
    else if (q.from && q.to) { start = new Date(q.from); end = new Date(q.to); }
    else { const r = currentMonthRange(); start = r.start; end = new Date(r.end.getTime() - 1); }

    const entries = await prisma.ledgerEntry.findMany({
      where: { journal: { bookedAt: { gte: start, lte: end }, userId: q.userId }, amountMinor: { gt: 0 }, account: { kind: 'EXPENSE' } },
      include: { account: true }
    });

    const map = new Map();
    for (const e of entries) {
      const prev = map.get(e.accountId) || { accountId: e.accountId, category: e.account.name, totalMinor: 0 };
      prev.totalMinor += e.amountMinor;
      map.set(e.accountId, prev);
    }
    res.json({ range: { from: start, to: end }, items: Array.from(map.values()) });
  } catch (e) { res.status(400).json({ error: e.message }); }
});