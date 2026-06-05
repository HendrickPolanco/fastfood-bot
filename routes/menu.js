const express = require('express')
const router  = express.Router()
const pool    = require('../db')

router.get('/', async (req, res) => {
  const result = await pool.query(
    'SELECT * FROM menu_items ORDER BY category_id'
  )
  res.json(result.rows)
})

router.patch('/:id/toggle', async (req, res) => {
  const { id } = req.params
  await pool.query(
    'UPDATE menu_items SET available = NOT available WHERE id = $1',
    [id]
  )
  res.json({ success: true })
})

router.patch('/:id/price', async (req, res) => {
  const { id }    = req.params
  const { price } = req.body
  await pool.query(
    'UPDATE menu_items SET price = $1 WHERE id = $2',
    [price, id]
  )
  res.json({ success: true })
})

module.exports = router