require('dotenv').config()
const express        = require('express')
const session        = require('express-session')
const { handleMessage } = require('./bot')
const stripe         = require('stripe')(process.env.STRIPE_SECRET_KEY)
const pool           = require('./db')
const requireAuth    = require('./middleware/auth')

const app = express()

// stripe webhook needs raw body — must be before other middleware
app.post('/stripe-webhook', express.raw({ type: 'application/json' }), async (req, res) => {
    const sig = req.headers['stripe-signature']
    let event
    try {
      event = stripe.webhooks.constructEvent(
        req.body,
        sig,
        process.env.STRIPE_WEBHOOK_SECRET
      )
    } catch (err) {
      console.error('Stripe webhook error:', err.message)
      return res.status(400).send(`Webhook Error: ${err.message}`)
    }
  
    if (event.type === 'checkout.session.completed') {
      const stripeSession = event.data.object
      const orderId       = stripeSession.metadata.order_id
  
      // update order in database
      await pool.query(
        `UPDATE orders SET payment_status = 'paid', payment_method = 'stripe' WHERE id = $1`,
        [orderId]
      )
  
      // find the customer phone from sessions
      const sessionResult = await pool.query(
        `SELECT phone, data FROM sessions WHERE data->>'orderId' = $1`,
        [orderId]
      )
  
      if (sessionResult.rows.length > 0) {
        const phone = sessionResult.rows[0].phone
  
        // reset session
        await pool.query(
          `UPDATE sessions SET data = $1 WHERE phone = $2`,
          [JSON.stringify({ step: 'idle', category: null, cart: [], currentItem: null }), phone]
        )
  
        // send WhatsApp message to customer
        const twilio = require('twilio')(
          process.env.TWILIO_ACCOUNT_SID,
          process.env.TWILIO_AUTH_TOKEN
        )
  
        await twilio.messages.create({
          from: 'whatsapp:+14155238886',
          to:   phone,
          body: `Payment confirmed for Order #${orderId}!\n\nYour order is being prepared. We will notify you when it is ready.`
        })
  
        console.log(`Payment confirmed and customer notified for order #${orderId}`)
      }
    }
  
    res.json({ received: true })
  })

// regular middleware
app.use(express.urlencoded({ extended: false }))
app.use(express.json())

// session middleware
app.use(session({
  secret:            process.env.SESSION_SECRET || 'burgerx-secret-key',
  resave:            false,
  saveUninitialized: false,
  cookie:            { secure: false, maxAge: 24 * 60 * 60 * 1000 } // 24 hours
}))

// public routes
app.use('/api/auth', require('./routes/auth'))

// protected routes
app.use('/api/orders', requireAuth, require('./routes/orders'))
app.use('/api/menu',   requireAuth, require('./routes/menu'))

// whatsapp webhook — public
app.post('/webhook', async (req, res) => {
  const message = req.body.Body
  const from    = req.body.From
  console.log(`Message from ${from}: ${message}`)
  const reply = await handleMessage(from, message)
  res.set('Content-Type', 'text/xml')
  res.send(`
    <Response>
      <Message>${reply}</Message>
    </Response>
  `)
})

// serve dashboard
app.use(express.static('public'))

// global error handler
process.on('unhandledRejection', (err) => {
  console.error('Unhandled error:', err.message)
})

const PORT = process.env.PORT || 4002
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`)
})