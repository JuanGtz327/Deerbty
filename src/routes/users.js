import { Router as Router6 } from 'express'
import { prisma } from '../prisma.js'
import { z } from 'zod'

export const users = Router6()

users.post('/new', async (req, res) => {

  const { name, email } = req.body

  const createdUser = await prisma.user.create({
    data: {
      name,
      email
    }
  })

  return res.status(201).send({ userId: createdUser.id })
})

users.get('/', async (req, res) => {
  try {
    const q = z.object({ userId: z.uuid() }).parse(req.query)
    const user = await prisma.user.findUnique({
      where: { id: q.userId },
      include: { accounts: true, budgets: true, installmentPlans: true, journals: true, recurringRules: true }
    })

    if (!user)
      res.status(404).json({ msg: 'Not user found for ' + q.userId })

    res.json(user)
  } catch (e) { res.status(400).json({ error: e.message }) }
})