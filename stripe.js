const Stripe = require('stripe')
const stripe = Stripe(process.env.STRIPE_SECRET_KEY)

async function createPaymentLink(orderId, cart) {
  const total = cart.reduce((sum, item) => {
    const extrasTotal = (item.extras || []).reduce((s, e) => s + parseFloat(e.extra_cost), 0)
    return sum + (parseFloat(item.price) + extrasTotal) * item.qty
  }, 0)

  // create a one-time payment link for this order
  const session = await stripe.checkout.sessions.create({
    payment_method_types: ['card'],
    line_items: [
      {
        price_data: {
          currency: 'usd',
          product_data: {
            name: `BurgerX Order #${orderId}`,
            description: cart.map(i => `${i.qty}x ${i.name}`).join(', ')
          },
          unit_amount: Math.round(total * 100) // stripe uses cents
        },
        quantity: 1
      }
    ],
    mode: 'payment',
    metadata: {
      order_id: String(orderId)
    },
    success_url: 'https://stripe.com/payments/success', // placeholder for now
    cancel_url:  'https://stripe.com'    // placeholder for now
  })

  return session.url
}

module.exports = { createPaymentLink }