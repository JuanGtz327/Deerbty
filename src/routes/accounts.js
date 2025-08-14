import { Router } from 'express'
import { prisma } from '../prisma.js'
import { z } from 'zod'

export const accounts = Router()

// Crear cuenta
accounts.post('/', async (req, res) => {
  try {
    const body = z.object({
      userId: z.uuid(),
      name: z.string(),
      kind: z.enum(['ASSET', 'LIABILITY', 'INCOME', 'EXPENSE', 'EQUITY']),
      subType: z.enum(['CHECKING', 'SAVINGS', 'CASH', 'CREDIT_CARD', 'LOAN', 'WALLET', 'INVESTMENT', 'OTHER']).optional(),
      currencyCode: z.string().default('MXN'),
      institution: z.string().optional(),
      numberLast4: z.string().optional(),
    }).parse(req.body)

    const created = await prisma.account.create({ data: body })
    res.status(201).json(created)
  } catch (e) { res.status(400).json({ error: e.message }) }
})

// Balance de una cuenta (suma de LedgerEntry.amountMinor)
accounts.get('/:accountId/balance', async (req, res) => {
  try {
    const { accountId } = z.object({ accountId: z.uuid() }).parse(req.params)
    const agg = await prisma.ledgerEntry.aggregate({
      _sum: { amountMinor: true },
      where: { accountId }
    })
    const sum = agg._sum.amountMinor || 0
    res.json({ accountId, balanceMinor: sum })
  } catch (e) { res.status(400).json({ error: e.message }) }
})

// Balances de todas las cuentas de un usuario (resumen)
accounts.get('/__by-user/balances', async (req, res) => {
  try {
    const q = z.object({ userId: z.uuid() }).parse(req.query)
    // groupBy por accountId
    const grouped = await prisma.ledgerEntry.groupBy({
      by: ['accountId'],
      _sum: { amountMinor: true },
      where: { account: { userId: q.userId } }
    })
    // join con cuentas
    const accounts = await prisma.account.findMany({ where: { userId: q.userId } })
    const map = new Map(grouped.map(g => [g.accountId, g._sum.amountMinor || 0]))
    const result = accounts.map(a => ({
      accountId: a.id,
      name: a.name,
      kind: a.kind,
      subType: a.subType,
      currencyCode: a.currencyCode,
      balanceMinor: map.get(a.id) || 0
    }))
    res.json(result)
  } catch (e) { res.status(400).json({ error: e.message }) }
})

// Listar cuentas por usuario
accounts.get('/', async (req, res) => {
  try {
    const q = z.object({ userId: z.string().uuid() }).parse(req.query)
    const list = await prisma.account.findMany({ where: { userId: q.userId, isArchived: false }, orderBy: { name: 'asc' } })
    res.json(list)
  } catch (e) { res.status(400).json({ error: e.message }) }
})