const pool = require('./db')
const { createPaymentLink } = require('./stripe')

async function getSession(phone) {
  const result = await pool.query(
    'SELECT data FROM sessions WHERE phone = $1',
    [phone]
  )
  if (result.rows.length > 0) {
    return result.rows[0].data
  }
  const defaultSession = { step: 'idle', category: null, cart: [], currentItem: null }
  await saveSession(phone, defaultSession)
  return defaultSession
}

async function saveSession(phone, data) {
  await pool.query(
    `INSERT INTO sessions (phone, data, updated_at)
     VALUES ($1, $2, NOW())
     ON CONFLICT (phone)
     DO UPDATE SET data = $2, updated_at = NOW()`,
    [phone, JSON.stringify(data)]
  )
}

async function saveOrder(phone, cart) {
  const total = cartTotal(cart)
  const result = await pool.query(
    `INSERT INTO orders (phone, items, total)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [phone, JSON.stringify(cart), total]
  )
  return result.rows[0].id
}

async function getMenu() {
  const result = await pool.query(
    'SELECT * FROM menu_items WHERE available = true ORDER BY category_id'
  )
  return result.rows
}

async function getItemIngredients(itemId) {
  const result = await pool.query(
    'SELECT * FROM item_ingredients WHERE item_id = $1',
    [itemId]
  )
  return result.rows
}

async function getExtraIngredients() {
  const result = await pool.query(
    'SELECT * FROM extra_ingredients WHERE available = true ORDER BY id'
  )
  return result.rows
}

function cartTotal(cart) {
  return cart.reduce((sum, item) => {
    const extrasTotal = (item.extras || []).reduce((s, e) => s + parseFloat(e.extra_cost), 0)
    return sum + (parseFloat(item.price) + extrasTotal) * item.qty
  }, 0)
}

function cartSummary(cart) {
  return cart.map(i => {
    const extrasTotal = (i.extras || []).reduce((s, e) => s + parseFloat(e.extra_cost), 0)
    const unitPrice   = parseFloat(i.price) + extrasTotal
    let line = `${i.qty}x ${i.name} — $${(unitPrice * i.qty).toFixed(2)}`
    if (i.extras && i.extras.length > 0) {
      line += `\n   + ${i.extras.map(e => e.name).join(', ')}`
    }
    if (i.removed && i.removed.length > 0) {
      line += `\n   - ${i.removed.join(', ')}`
    }
    return line
  }).join('\n')
}

function buildOrderReview(cart) {
  const lines = cart.map((item, index) => {
    const extrasTotal = (item.extras || []).reduce((s, e) => s + parseFloat(e.extra_cost), 0)
    const unitPrice   = parseFloat(item.price) + extrasTotal
    let line = `[${index + 1}] ${item.qty}x ${item.name} — $${(unitPrice * item.qty).toFixed(2)}`
    if (item.extras && item.extras.length > 0) {
      line += `\n   + ${item.extras.map(e => e.name).join(', ')}`
    }
    if (item.removed && item.removed.length > 0) {
      line += `\n   - ${item.removed.join(', ')}`
    }
    return line
  }).join('\n')
  return `Review your order:\n\n${lines}\n\nTotal: $${cartTotal(cart).toFixed(2)}\n\nReply a number to remove that item\nReply YES to confirm\nReply NO to cancel\n[0] Cancel order`
}

function addToCart(cart, item) {
  cart.push({ ...item })
}

function buildMenuMessage(items) {
  const categories = [...new Set(items.map(i => i.category_id))]
  const lines = categories.map(catId => {
    const item = items.find(i => i.category_id === catId)
    return `[${catId}] ${item.category_name}`
  })
  return `Welcome to BurgerX!\n\nWhat would you like?\n${lines.join('\n')}\n[0] Cancel`
}

function buildCategoryMessage(items, categoryId) {
  const categoryItems = items.filter(i => i.category_id === categoryId)
  const lines = categoryItems.map((item, index) =>
    `[${index + 1}] ${item.name} — $${item.price}`
  )
  return `${categoryItems[0].category_name}:\n\n${lines.join('\n')}\n[0] Cancel`
}

function buildExtrasMessage(extras) {
  const lines = extras.map((e, i) => `[${i + 1}] ${e.name} +$${parseFloat(e.extra_cost).toFixed(2)}`).join('\n')
  return `Choose ingredients to add:\n\n${lines}\n\nReply with numbers separated by commas\nExample: 1,3\n[0] Cancel`
}

function buildRemoveMessage(ingredients) {
  const lines = ingredients.map((ing, i) => `[${i + 1}] ${ing.name}`).join('\n')
  return `Choose ingredients to remove:\n\n${lines}\n\nReply with numbers separated by commas\nExample: 1,3\n[0] Cancel`
}

async function handleMessage(phone, message) {
  const session = await getSession(phone)
  const items   = await getMenu()
  const msg     = message.trim().toLowerCase()

  // reset session with greeting words — prevents stuck sessions
  const greetings = ['hi', 'hello', 'hola', 'start', 'restart', 'reset', 'menu', 'hey']
  if (greetings.includes(msg) && session.step !== 'idle') {
    await saveSession(phone, { step: 'idle', category: null, cart: [], currentItem: null })
    session.step = 'idle'
    return buildMenuMessage(items)
  }



  // cancel at any point
  if (msg === '0') {
    await saveSession(phone, { step: 'idle', category: null, cart: [], currentItem: null })
    return 'Order cancelled. Type anything to start a new order.'
  }

  // step: idle
  if (session.step === 'idle') {
    session.step = 'menu'
    await saveSession(phone, session)
    return buildMenuMessage(items)
  }

  // step: menu — pick category
  if (session.step === 'menu') {
    const categories = [...new Set(items.map(i => i.category_id))]
    if (!categories.includes(msg)) {
      return 'Please choose a valid option:\n' + buildMenuMessage(items)
    }
    session.category = msg
    session.step = 'picking'
    await saveSession(phone, session)
    return buildCategoryMessage(items, msg)
  }

  // step: picking — pick item
  if (session.step === 'picking') {
    const categoryItems = items.filter(i => i.category_id === session.category)
    const index = parseInt(msg) - 1
    if (isNaN(index) || index < 0 || index >= categoryItems.length) {
      return 'Please choose a valid number:\n' + buildCategoryMessage(items, session.category)
    }
    const selected = categoryItems[index]
    session.currentItem = { ...selected, extras: [], removed: [], qty: 1 }

    // only burgers have ingredients — everything else goes straight to quantity
    const ingredients = await getItemIngredients(selected.id)
    if (ingredients.length === 0) {
      session.step = 'quantity'
      await saveSession(phone, session)
      return `You selected: ${selected.name} — $${selected.price}\n\nHow many would you like?\nReply with a number:\n[0] Cancel`
    }

    session.step = 'customize'
    await saveSession(phone, session)
    return `You selected: ${selected.name} — $${selected.price}\n\nWould you like to customize it?\n[1] Add ingredients\n[2] Remove ingredients\n[3] No changes\n[0] Cancel`
  }

  // step: customize — add, remove or skip
  if (session.step === 'customize') {
    if (msg === '1') {
      // load extras fresh from DB every time — don't store in session
      const extras = await getExtraIngredients()
      session.step = 'adding'
      await saveSession(phone, session)
      return buildExtrasMessage(extras)
    }
    if (msg === '2') {
      // load ingredients fresh from DB every time — don't store in session
      const ingredients = await getItemIngredients(session.currentItem.id)
      session.step = 'removing'
      await saveSession(phone, session)
      return buildRemoveMessage(ingredients)
    }
    if (msg === '3') {
      session.step = 'quantity'
      await saveSession(phone, session)
      return `How many ${session.currentItem.name}s would you like?\nReply with a number:\n[0] Cancel`
    }
    return `Please reply [1] Add ingredients, [2] Remove ingredients or [3] No changes\n[0] Cancel`
  }

  // step: adding — load extras fresh from DB
  if (session.step === 'adding') {
    const extras  = await getExtraIngredients()
    const choices = msg.split(',').map(n => parseInt(n.trim()) - 1)
    const invalid = choices.some(i => isNaN(i) || i < 0 || i >= extras.length)
    if (invalid) {
      return `Invalid choice.\n` + buildExtrasMessage(extras)
    }
    const selected = choices.map(i => extras[i])
    session.currentItem.extras = [...(session.currentItem.extras || []), ...selected]
    session.step = 'customize'
    await saveSession(phone, session)
    const addedNames = selected.map(e => e.name).join(', ')
    return `Added: ${addedNames}\n\nAnything else?\n[1] Add more ingredients\n[2] Remove ingredients\n[3] No changes\n[0] Cancel`
  }

  // step: removing — load ingredients fresh from DB
  if (session.step === 'removing') {
    const ingredients = await getItemIngredients(session.currentItem.id)
    const choices     = msg.split(',').map(n => parseInt(n.trim()) - 1)
    const invalid     = choices.some(i => isNaN(i) || i < 0 || i >= ingredients.length)
    if (invalid) {
      return `Invalid choice.\n` + buildRemoveMessage(ingredients)
    }
    const removed = choices.map(i => ingredients[i].name)
    session.currentItem.removed = [...(session.currentItem.removed || []), ...removed]
    session.step = 'customize'
    await saveSession(phone, session)
    const removedNames = removed.join(', ')
    return `Removed: ${removedNames}\n\nAnything else?\n[1] Add more ingredients\n[2] Remove ingredients\n[3] No changes\n[0] Cancel`
  }

  // step: quantity — how many
  if (session.step === 'quantity') {
    const qty = parseInt(msg)
    if (isNaN(qty) || qty < 1 || qty > 20) {
      return 'Please reply with a valid number between 1 and 20:\n[0] Cancel'
    }
    session.currentItem.qty = qty
    addToCart(session.cart, session.currentItem)
    session.currentItem = null
    session.step = 'cart'
    await saveSession(phone, session)
    return `Added to cart!\n\nYour cart:\n${cartSummary(session.cart)}\n\nTotal: $${cartTotal(session.cart).toFixed(2)}\n\nReply:\n[1] Add more\n[2] Confirm order\n[0] Cancel order`
  }

  // step: cart — add more or go to review
  if (session.step === 'cart') {
    if (msg === '1') {
      session.step = 'menu'
      await saveSession(phone, session)
      return buildMenuMessage(items)
    }
    if (msg === '2') {
      session.step = 'reviewing'
      await saveSession(phone, session)
      return buildOrderReview(session.cart)
    }
    return 'Reply [1] to add more or [2] to confirm order\n[0] Cancel order'
  }

  // step: reviewing — remove items or confirm
  if (session.step === 'reviewing') {
    if (msg === 'yes') {
      session.step = 'confirm'
      await saveSession(phone, session)
      return `Your final order:\n\n${cartSummary(session.cart)}\n\nTotal: $${cartTotal(session.cart).toFixed(2)}\n\nConfirm? Reply YES or NO\n[0] Cancel order`
    }
    if (msg === 'no') {
      await saveSession(phone, { step: 'idle', category: null, cart: [], currentItem: null })
      return 'Order cancelled. Type anything to start again.'
    }
    const index = parseInt(msg) - 1
    if (!isNaN(index) && index >= 0 && index < session.cart.length) {
      const removed = session.cart.splice(index, 1)
      await saveSession(phone, session)
      if (session.cart.length === 0) {
        await saveSession(phone, { step: 'idle', category: null, cart: [], currentItem: null })
        return 'Your cart is empty. Type anything to start a new order.'
      }
      return `Removed: ${removed[0].name}\n\n` + buildOrderReview(session.cart)
    }
    return buildOrderReview(session.cart)
  }

 // step: confirm
 if (session.step === 'confirm') {
    if (msg === 'yes') {
      session.step = 'payment_method'
      await saveSession(phone, session)
      return `How would you like to pay?\n\n[1] Pay online (card)\n[2] Pay in person (cash)\n[0] Cancel order`
    }
    if (msg === 'no') {
      await saveSession(phone, { step: 'idle', category: null, cart: [], currentItem: null })
      return 'Order cancelled. Type anything to start again.'
    }
    return 'Please reply YES to confirm or NO to cancel\n[0] Cancel order'
  }

  // step: payment_method — online or in person
  if (session.step === 'payment_method') {
    if (msg === '1') {
        try {
            const orderId    = await saveOrder(phone, session.cart)
            const total      = cartTotal(session.cart)
            const paymentUrl = await createPaymentLink(orderId, session.cart)
    
            await pool.query(
              'UPDATE orders SET payment_method = $1 WHERE id = $2',
              ['stripe_pending', orderId]
            )
    
            await saveSession(phone, { step: 'waiting_payment', orderId, cart: session.cart, currentItem: null })
    
            return `Order #${orderId} confirmed!\n\nTotal: $${total.toFixed(2)}\n\nPay here:\n${paymentUrl}\n\nWe will notify you once payment is received.`
          } catch (err) {
            console.error('Stripe error:', err.message)
            return `Sorry, there was an error processing your payment. Please try again or pay in person.\n\n[1] Try again\n[2] Pay in person\n[0] Cancel`
          }
    }
    if (msg === '2') {
      const orderId = await saveOrder(phone, session.cart)
      const total   = cartTotal(session.cart)

      await pool.query(
        'UPDATE orders SET payment_method = $1 WHERE id = $2',
        ['cash', orderId]
      )

      await saveSession(phone, { step: 'idle', category: null, cart: [], currentItem: null })

      return `Order #${orderId} confirmed!\n\nTotal: $${total.toFixed(2)}\n\nPay cash when you pick up your order.\n\nWe will notify you when it is ready.`
    }
    return `Please reply [1] Pay online or [2] Pay in person\n[0] Cancel order`
  }

  // step: waiting_payment — customer paid or wants to cancel
  if (session.step === 'waiting_payment') {
    if (msg === '0') {
      await saveSession(phone, { step: 'idle', category: null, cart: [], currentItem: null })
      return 'Order cancelled. Type anything to start a new order.'
    }
    return `Your order is waiting for payment.\n\nIf you already paid please wait a moment.\n[0] Cancel order`
  }
 

  // fallback
  await saveSession(phone, { step: 'idle', category: null, cart: [], currentItem: null })
  return buildMenuMessage(items)
}

module.exports = { handleMessage }