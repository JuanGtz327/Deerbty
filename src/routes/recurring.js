import { Router as Router4 } from 'express'
import { prisma } from '../prisma.js'
import { z } from 'zod'
import { iterateMonthlyByDay } from '../lib/rrule.js'

export const recurring = Router4()

// Crear TemplateJournal (plantilla de asiento)
recurring.post('/templates', async (req, res) => {
  try {
    const body = z.object({
      userId: z.uuid(),
      description: z.string().optional(),
      merchantId: z.uuid().optional(),
      currencyCode: z.string().default('MXN'),
      lines: z.array(z.object({ accountId: z.string().uuid(), amountMinor: z.number().int(), memo: z.string().optional() })).min(2),
    }).parse(req.body)

    // Validar balance 0
    const sum = body.lines.reduce((a, l) => a + l.amountMinor, 0)
    if (sum !== 0) return res.status(400).json({ error: 'Template no balanceado' })

    const created = await prisma.$transaction(async (tx) => {
      const t = await tx.templateJournal.create({ data: {
        userId: body.userId,
        description: body.description,
        merchantId: body.merchantId,
        currencyCode: body.currencyCode,
      }})
      await tx.templateJournalLine.createMany({ data: body.lines.map(l => ({ ...l, templateId: t.id })) })
      return t
    })

    res.status(201).json(created)
  } catch (e) { res.status(400).json({ error: e.message }) }
})

// Crear RecurringRule mensual por día
recurring.post('/rules', async (req, res) => {
  try {
    const body = z.object({
      userId: z.uuid(),
      name: z.string(),
      templateId: z.uuid(),
      byMonthDay: z.number().int().min(1).max(31),
      startsOn: z.preprocess(
        (val) => (typeof val === "string" ? new Date(val) : val),
        z.date().optional()
      ),
      endsOn: z.preprocess(
        (val) => (typeof val === "string" ? new Date(val) : val),
        z.date().optional()
      ),
    }).parse(req.body)

    const rrule = `FREQ=MONTHLY;BYMONTHDAY=${body.byMonthDay}`
    const created = await prisma.recurringRule.create({ data: {
      userId: body.userId,
      name: body.name,
      templateId: body.templateId,
      rrule, startsOn: body.startsOn ? new Date(body.startsOn) : null,
      endsOn: body.endsOn ? new Date(body.endsOn) : null,
      isActive: true,
    }})
    res.status(201).json(created)
  } catch (e) { res.status(400).json({ error: e.message }) }
})

// Ejecutar reglas que caen "hoy" (cron friendly)
recurring.post('/run-today', async (req, res) => {
  try {
    const today = new Date()
    const y = today.getUTCFullYear(), m = today.getUTCMonth(), d = today.getUTCDate()
    const rules = await prisma.recurringRule.findMany({ where: { isActive: true }, include: { template: { include: { lines: true } } } })

    const executed = []
    for (const r of rules) {
      // Soporte simple BYMONTHDAY=N
      const match = r.rrule.match(/BYMONTHDAY=(\d{1,2})/)
      const byDay = match ? parseInt(match[1], 10) : null
      if (!byDay) continue
      const candidate = new Date(Date.UTC(y, m, Math.min(byDay, 28)))
      if (r.startsOn && candidate < r.startsOn) continue
      if (r.endsOn && candidate > r.endsOn) continue
      if (candidate.getUTCFullYear()===y && candidate.getUTCMonth()===m && candidate.getUTCDate()===d) {
        // generar Journal desde template
        const j = await prisma.$transaction(async (tx) => {
          const jr = await tx.journal.create({ data: {
            userId: r.userId,
            bookedAt: candidate,
            description: r.template.description ?? r.name,
            kind: 'NORMAL',
            merchantId: r.template.merchantId,
            currencyCode: r.template.currencyCode,
          }})
          await tx.ledgerEntry.createMany({ data: r.template.lines.map(L => ({
            journalId: jr.id, accountId: L.accountId, amountMinor: L.amountMinor, memo: L.memo ?? undefined,
          })) })
          return jr
        })
        executed.push({ ruleId: r.id, journalId: j.id })
      }
    }

    res.json({ executed })
  } catch (e) { res.status(400).json({ error: e.message }) }
})