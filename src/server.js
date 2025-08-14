import express from 'express'
import cors from 'cors'
import morgan from 'morgan'
import { accounts } from './routes/accounts.js'
import { journals } from './routes/journals.js'
import { msi } from './routes/msi.js'
import { recurring } from './routes/recurring.js'
import { statements } from './routes/statements.js'
import { users } from './routes/users.js'
import { reports } from './routes/reports.js'

const app = express()
app.use(cors())
app.use(express.json())
app.use(express.urlencoded({
    extended: false,
}))
app.use(morgan('dev'))

app.get('/health', (_, res) => res.json({ ok: true }))
app.use('/users', users)
app.use('/accounts', accounts)
app.use('/journals', journals)
app.use('/msi', msi)
app.use('/recurring', recurring)
app.use('/statements', statements)
app.use('/reports', reports)

const PORT = process.env.PORT || 3000
app.listen(PORT, () => console.log(`API running on http://localhost:${PORT}`))

// ======================= Ejemplos de uso (curl) =======================
// 1) Crear cuenta BBVA (ASSET)
// curl -X POST http://localhost:3000/accounts -H 'Content-Type: application/json' -d '{
//   "userId": "<uuid>", "name":"BBVA Nómina", "kind":"ASSET", "subType":"CHECKING"
// }'
//
// 2) Registrar gasto simple (Comida desde BBVA, $250.00)
// curl -X POST http://localhost:3000/journals/expense -H 'Content-Type: application/json' -d '{
//   "userId":"<uuid>", "bookedAt":"2025-08-13T00:00:00.000Z",
//   "expenseAccountId":"<uuid COMIDA>", "payingAccountId":"<uuid BBVA>", "amountMinor":25000,
//   "description":"Comida en fondita"
// }'
//
// 3) Crear plan MSI 12 meses (TV $12,000)
// curl -X POST http://localhost:3000/msi/plans -H 'Content-Type: application/json' -d '{
//   "userId":"<uuid>", "cardAccountId":"<uuid TARJETA>", "startDate":"2025-08-10",
//   "months":12, "totalAmountMinor":1200000, "amountPerInstallmentMinor":100000,
//   "recognition":"PER_INSTALLMENT", "merchantId":"<uuid AMAZON>", "dueDay":25
// }'
//
// 4) Postear cuota 1/12 a gasto + tarjeta
// curl -X POST http://localhost:3000/msi/charges/<chargeId>/post -H 'Content-Type: application/json' -d '{
//   "userId":"<uuid>", "expenseAccountId":"<uuid ELECTRONICA>" }'
//
// 5) Crear plantilla Netflix y regla mensual día 5
// curl -X POST http://localhost:3000/recurring/templates -H 'Content-Type: application/json' -d '{
//   "userId":"<uuid>", "description":"Netflix mensual",
//   "lines":[ {"accountId":"<uuid ENTRETENIMIENTO>", "amountMinor":29900}, {"accountId":"<uuid BBVA>", "amountMinor":-29900} ]
// }'
// curl -X POST http://localhost:3000/recurring/rules -H 'Content-Type: application/json' -d '{
//   "userId":"<uuid>", "name":"Netflix", "templateId":"<uuid TEMPLATE>", "byMonthDay":5
// }'
//
// 6) Ejecutar reglas de hoy (simula cron diario)
// curl -X POST http://localhost:3000/recurring/run-today
//
// 7) Generar Statement y adjuntar journals por fecha
// curl -X POST http://localhost:3000/statements/generate -H 'Content-Type: application/json' -d '{
//   "cardAccountId":"<uuid TARJETA>", "periodStart":"2025-07-11", "periodEnd":"2025-08-10",
//   "closingDate":"2025-08-10", "dueDate":"2025-08-25",
//   "statementBalanceMinor":500000, "minimumPaymentMinor":150000
// }'
// curl -X POST http://localhost:3000/statements/<statementId>/attach-by-date
