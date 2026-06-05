const express = require('express')
const router  = express.Router()
const pool    = require('../db')

router.get('/', async (req, res) => {
  const result = await pool.query(
    `SELECT * FROM orders ORDER BY created_at DESC LIMIT 50`
  )
  res.json(result.rows)
})

router.get('/history', async (req, res) => {
  const { status, payment_status, date } = req.query

  let query  = 'SELECT * FROM orders WHERE 1=1'
  const params = []
  let i = 1

  if (status) {
    query += ` AND status = $${i++}`
    params.push(status)
  }

  if (payment_status) {
    query += ` AND payment_status = $${i++}`
    params.push(payment_status)
  }

  if (date) {
    query += ` AND DATE(created_at) = $${i++}`
    params.push(date)
  }

  query += ' ORDER BY created_at DESC'

  const result = await pool.query(query, params)
  res.json(result.rows)
})

router.patch('/:id/status', async (req, res) => {
  const { id }     = req.params
  const { status } = req.body
  await pool.query(
    'UPDATE orders SET status = $1 WHERE id = $2',
    [status, id]
  )
  res.json({ success: true })
})

router.patch('/:id/payment', async (req, res) => {
  const { id } = req.params
  await pool.query(
    `UPDATE orders SET payment_status = 'paid' WHERE id = $1`,
    [id]
  )
  res.json({ success: true })
})

module.exports = router