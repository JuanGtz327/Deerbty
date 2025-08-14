import { Router as Router3 } from 'express'
import { prisma } from '../prisma.js'
import { z } from 'zod'

export const msi = Router3()

// Crear plan MSI + generar cuotas (InstallmentCharge)
msi.post('/plans', async (req, res) => {
  try {
    const body = z.object({
      userId: z.uuid(),
      cardAccountId: z.uuid(),
      startDate: z.preprocess(
        (val) => (typeof val === "string" ? new Date(val) : val),
        z.date()
      ), // fecha de compra
      months: z.number().int().min(2).max(60),
      totalAmountMinor: z.number().int().positive(),
      amountPerInstallmentMinor: z.number().int().positive(),
      recognition: z.enum(['UPFRONT','PER_INSTALLMENT']).default('PER_INSTALLMENT'),
      merchantId: z.uuid().optional(),
      interestRate: z.string().optional(), // Decimal
      notes: z.string().optional(),
      dueDay: z.number().int().min(1).max(31).default(25),
    }).parse(req.body)

    const plan = await prisma.$transaction(async (tx) => {
      const created = await tx.installmentPlan.create({ data: {
        userId: body.userId,
        cardAccountId: body.cardAccountId,
        startDate: new Date(body.startDate),
        months: body.months,
        totalAmountMinor: body.totalAmountMinor,
        amountPerInstallmentMinor: body.amountPerInstallmentMinor,
        interestRate: body.interestRate ? new prisma.Prisma.Decimal(body.interestRate) : null,
        recognition: body.recognition,
        merchantId: body.merchantId,
        notes: body.notes,
      }})

      // generar cuotas 1..N (vencen mes siguiente al de compra por convención)
      const start = new Date(body.startDate)
      for (let i=1;i<=body.months;i++){
        const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth()+i, Math.min(body.dueDay, 28)))
        await tx.installmentCharge.create({ data: {
          planId: created.id,
          sequenceNumber: i,
          dueDate: d,
          principalMinor: body.amountPerInstallmentMinor,
          interestMinor: 0,
          status: 'PENDING'
        }})
      }
      return created
    })

    res.status(201).json(plan)
  } catch (e) { res.status(400).json({ error: e.message }) }
})

// Postear (reconocer) una cuota concreta como Journal (PER_INSTALLMENT)
msi.post('/charges/:chargeId/post', async (req, res) => {
  try {
    const { chargeId } = req.params
    const body = z.object({
      userId: z.uuid(),
      expenseAccountId: z.uuid(), // categoría (p.ej. Electrónica)
      description: z.string().optional(),
    }).parse(req.body)

    const charge = await prisma.installmentCharge.findUnique({ where: { id: chargeId }, include: { plan: true } })
    if (!charge) return res.status(404).json({ error: 'Charge no encontrado' })
    if (charge.status !== 'PENDING') return res.status(400).json({ error: 'Charge no está PENDING' })

    const journal = await prisma.$transaction(async (tx) => {
      const j = await tx.journal.create({ data: {
        userId: body.userId,
        bookedAt: charge.dueDate,
        description: body.description ?? `MSI ${charge.sequenceNumber}/${charge.plan.months}`,
        kind: 'NORMAL',
        merchantId: charge.plan.merchantId ?? null,
        currencyCode: 'MXN',
      }})
      await tx.ledgerEntry.createMany({ data: [
        { journalId: j.id, accountId: body.expenseAccountId, amountMinor: +charge.principalMinor, memo: 'Gasto MSI' },
        { journalId: j.id, accountId: charge.plan.cardAccountId, amountMinor: -charge.principalMinor, memo: 'Contra tarjeta' },
      ]})
      await tx.installmentCharge.update({ where: { id: charge.id }, data: { status: 'POSTED', postedJournalId: j.id } })
      return j
    })

    res.status(201).json(journal)
  } catch (e) { res.status(400).json({ error: e.message }) }
})

// Listar próximos cargos (n días)
msi.get('/charges/upcoming', async (req, res) => {
  try {
    const q = z.object({ userId: z.string().uuid(), withinDays: z.coerce.number().int().min(1).max(120).default(60) }).parse(req.query)
    const now = new Date()
    const until = new Date(now.getTime() + q.withinDays*24*3600*1000)
    const list = await prisma.installmentCharge.findMany({
      where: { status: 'PENDING', plan: { userId: q.userId }, dueDate: { gte: now, lt: until } },
      orderBy: { dueDate: 'asc' }, include: { plan: true }
    })
    res.json(list)
  } catch (e) { res.status(400).json({ error: e.message }) }
})