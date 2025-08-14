import { Router as Router5 } from 'express'
import { prisma } from '../prisma.js'
import { z } from 'zod'

export const statements = Router5()

// Generar Statement para una tarjeta en un rango/ciclo
statements.post('/generate', async (req, res) => {
  try {
    const body = z.object({
      cardAccountId: z.uuid(),
      periodStart: z.preprocess(
        (val) => (typeof val === "string" ? new Date(val) : val),
        z.date()
      ),
      periodEnd: z.preprocess(
        (val) => (typeof val === "string" ? new Date(val) : val),
        z.date()
      ),
      closingDate: z.preprocess(
        (val) => (typeof val === "string" ? new Date(val) : val),
        z.date()
      ),
      dueDate: z.preprocess(
        (val) => (typeof val === "string" ? new Date(val) : val),
        z.date()
      ),
      statementBalanceMinor: z.number().int(),
      minimumPaymentMinor: z.number().int(),
    }).parse(req.body)

    const st = await prisma.statement.create({ data: {
      cardAccountId: body.cardAccountId,
      periodStart: new Date(body.periodStart),
      periodEnd: new Date(body.periodEnd),
      closingDate: new Date(body.closingDate),
      dueDate: new Date(body.dueDate),
      statementBalanceMinor: body.statementBalanceMinor,
      minimumPaymentMinor: body.minimumPaymentMinor,
    }})

    res.status(201).json(st)
  } catch (e) { res.status(400).json({ error: e.message }) }
})

// Asignar Journals a un Statement (líneas) — por fecha
statements.post('/:statementId/attach-by-date', async (req, res) => {
  try {
    const { statementId } = req.params
    const st = await prisma.statement.findUnique({ where: { id: statementId } })
    if (!st) return res.status(404).json({ error: 'Statement no encontrado' })

    const journals = await prisma.journal.findMany({ where: { bookedAt: { gte: st.periodStart, lte: st.periodEnd } } })
    await prisma.statementLine.createMany({ data: journals.map(j => ({ statementId: st.id, journalId: j.id })) })
    res.json({ attached: journals.length })
  } catch (e) { res.status(400).json({ error: e.message }) }
})

// Próximos vencimientos de tarjeta (por dueDate)
statements.get('/upcoming', async (req, res) => {
  try {
    const q = z.object({ withinDays: z.coerce.number().int().min(1).max(120).default(60) }).parse(req.query)
    const now = new Date()
    const until = new Date(now.getTime() + q.withinDays*24*3600*1000)
    const list = await prisma.statement.findMany({ where: { dueDate: { gte: now, lt: until } }, orderBy: { dueDate: 'asc' } })
    res.json(list)
  } catch (e) { res.status(400).json({ error: e.message }) }
})
