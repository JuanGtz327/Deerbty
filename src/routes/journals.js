import { Router as Router2 } from 'express'
import { createBalancedJournal, recordExpense, payCreditCard } from '../lib/accounting.js'
import { z } from 'zod'

export const journals = Router2()

// Crear journal genérico balanceado
journals.post('/', async (req, res) => {
  try { const j = await createBalancedJournal(req.body); res.status(201).json(j) }
  catch (e) { res.status(400).json({ error: e.message }) }
})

// Atajo: registrar gasto simple
journals.post('/expense', async (req, res) => {
  try {
    const body = z.object({
      userId: z.uuid(),
      bookedAt: z.preprocess(
        (val) => (typeof val === "string" ? new Date(val) : val),
        z.date()
      ),
      expenseAccountId: z.uuid(),
      payingAccountId: z.uuid(),
      amountMinor: z.number().int().positive(),
      description: z.string().optional(),
      merchantId: z.uuid().optional(),
    }).parse(req.body)
    const j = await recordExpense(body)
    res.status(201).json(j)
  } catch (e) { res.status(400).json({ error: e.message }) }
})

// Atajo: pago de tarjeta
journals.post('/pay-card', async (req, res) => {
  try {
    const body = z.object({
      userId: z.uuid(),
      bookedAt: z.preprocess(
        (val) => (typeof val === "string" ? new Date(val) : val),
        z.date()
      ),
      cardAccountId: z.uuid(),
      bankAccountId: z.uuid(),
      amountMinor: z.number().int().positive(),
      description: z.string().optional(),
    }).parse(req.body)
    const j = await payCreditCard(body)
    res.status(201).json(j)
  } catch (e) { res.status(400).json({ error: e.message }) }
})