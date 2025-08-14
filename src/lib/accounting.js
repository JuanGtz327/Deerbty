import { prisma } from '../prisma.js'
import { z } from 'zod'

// Crea Journal + múltiples LedgerEntries y asegura balance 0
export const CreateJournalInput = z.object({
  userId: z.uuid(),
  bookedAt: z.preprocess(
    (val) => (typeof val === "string" ? new Date(val) : val),
    z.date()
  ),
  description: z.string().optional(),
  kind: z.enum(['NORMAL','TRANSFER','STATEMENT_PAYMENT','FEE','INTEREST','ADJUSTMENT']).default('NORMAL'),
  merchantId: z.uuid().optional(),
  currencyCode: z.string().default('MXN'),
  entries: z.array(z.object({
    accountId: z.uuid(),
    amountMinor: z.number().int(), // +debito, -credito
    memo: z.string().optional(),
    currencyCode: z.string().optional(),
    fxRate: z.string().optional(), // Decimal as string
  })).min(2)
})

export async function createBalancedJournal(input) {
  const parsed = CreateJournalInput.parse(input)
  const sum = parsed.entries.reduce((acc, e) => acc + e.amountMinor, 0)
  if (sum !== 0) throw new Error('Journal no balanceado: la suma de entries debe ser 0')

  return await prisma.$transaction(async (tx) => {
    const journal = await tx.journal.create({ data: {
      userId: parsed.userId,
      bookedAt: new Date(parsed.bookedAt),
      description: parsed.description,
      kind: parsed.kind,
      merchantId: parsed.merchantId,
      currencyCode: parsed.currencyCode,
    }})
    await tx.ledgerEntry.createMany({ data: parsed.entries.map(e => ({
      journalId: journal.id,
      accountId: e.accountId,
      amountMinor: e.amountMinor,
      memo: e.memo,
      currencyCode: e.currencyCode,
      fxRate: e.fxRate ? new prisma.Prisma.Decimal(e.fxRate) : undefined,
    }))})
    return journal
  })
}

// Helpers de atajo para casos comunes
export async function recordExpense({ userId, bookedAt, expenseAccountId, payingAccountId, amountMinor, description, merchantId }) {
  return createBalancedJournal({
    userId, bookedAt, description, merchantId,
    kind: 'NORMAL',
    entries: [
      { accountId: expenseAccountId, amountMinor: +amountMinor, memo: 'Gasto' },
      { accountId: payingAccountId, amountMinor: -amountMinor, memo: 'Salida de fondos' },
    ]
  })
}

export async function payCreditCard({ userId, bookedAt, cardAccountId, bankAccountId, amountMinor, description }) {
  return createBalancedJournal({
    userId, bookedAt, description, kind: 'TRANSFER',
    entries: [
      { accountId: cardAccountId, amountMinor: +amountMinor, memo: 'Pago a tarjeta' },
      { accountId: bankAccountId, amountMinor: -amountMinor, memo: 'Salida banco' },
    ]
  })
}
