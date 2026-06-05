const STATUS_CYCLE  = ['new', 'preparing', 'ready', 'delivered']
const STATUS_LABELS = { new: 'New', preparing: 'Preparing', ready: 'Ready', delivered: 'Delivered' }
const STATUS_BADGES = { new: 'badge-new', preparing: 'badge-preparing', ready: 'badge-ready', delivered: 'badge-delivered' }

let currentOrderFilter = 'active'

// check authentication on load
async function checkAuth() {
    const res = await fetch('/api/orders')
    if (res.status === 401) {
      window.location.href = '/login.html'
    }
  }
  
  // logout button
  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' })
    window.location.href = '/login.html'
  }
  
  checkAuth()

function showSection(id, btn) {
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'))
  document.querySelectorAll('nav button').forEach(b => b.classList.remove('active'))
  document.getElementById(id).classList.add('active')
  btn.classList.add('active')
  if (id === 'menu')    loadMenu()
  if (id === 'history') loadHistory()
}

function setOrderFilter(filter, btn) {
  currentOrderFilter = filter
  document.querySelectorAll('.filter-tab').forEach(b => b.classList.remove('active'))
  btn.classList.add('active')
  loadOrders()
}

function formatTime(dateStr) {
  const d = new Date(dateStr)
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function formatDate(dateStr) {
  const d = new Date(dateStr)
  return d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })
}

function formatItems(items) {
  return items.map(i => {
    let line = `${i.qty}x ${i.name}`
    if (i.extras  && i.extras.length)  line += ` (+${i.extras.map(e => e.name).join(', ')})`
    if (i.removed && i.removed.length) line += ` (no ${i.removed.join(', ')})`
    return line
  }).join('<br>')
}

async function loadOrders() {
  const res    = await fetch('/api/orders')
  const all    = await res.json()
  const orders = currentOrderFilter === 'active'
    ? all.filter(o => o.status !== 'delivered')
    : all

  const grid = document.getElementById('order-grid')

  if (orders.length === 0) {
    grid.innerHTML = '<p class="empty-state">No orders found.</p>'
    return
  }

  grid.innerHTML = orders.map(order => buildOrderCard(order)).join('')

  document.getElementById('last-updated').textContent =
    `Updated ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
}

function buildOrderCard(order) {
  const items       = typeof order.items === 'string' ? JSON.parse(order.items) : order.items
  const statusBadge = STATUS_BADGES[order.status] || 'badge-new'
  const statusLabel = STATUS_LABELS[order.status] || order.status
  const payBadge    = order.payment_status === 'paid' ? 'badge-paid' : 'badge-pending'
  const payLabel    = order.payment_status === 'paid' ? 'Paid' : 'Pending'
  const methodLabel = order.payment_method === 'cash' ? 'Cash' : order.payment_method === 'stripe' ? 'Card' : ''
  const methodBadge = order.payment_method === 'cash' ? 'badge-cash' : ''

  const cashBtn = order.payment_method === 'cash' && order.payment_status !== 'paid'
    ? `<button class="cash-confirm-btn" onclick="confirmCash(${order.id})">Confirm cash</button>`
    : ''

  const isDeliveredAndPaid = order.status === 'delivered' && order.payment_status === 'paid'
  const actionBtn = isDeliveredAndPaid
    ? `<button class="remove-btn" onclick="removeCard(${order.id})">Remove</button>`
    : `<button class="status-btn" id="status-btn-${order.id}" onclick="nextStatus(${order.id}, '${order.status}')">
        ${order.status === 'delivered' ? 'Done' : 'Advance →'}
       </button>`

  return `
    <div class="order-card" id="order-${order.id}">
      <div class="order-header">
        <span class="order-num">Order #${String(order.id).padStart(3, '0')}</span>
        <span class="order-time">${formatTime(order.created_at)}</span>
      </div>
      <div class="order-items">${formatItems(items)}</div>
      <div style="margin-bottom:10px;">
        <span class="badge ${statusBadge}" id="status-badge-${order.id}">${statusLabel}</span>
        <span class="badge ${payBadge}"    id="pay-badge-${order.id}">${payLabel}</span>
        ${methodLabel ? `<span class="badge ${methodBadge}">${methodLabel}</span>` : ''}
        <span id="cash-btn-${order.id}">${cashBtn}</span>
      </div>
      <div class="order-footer">
        <span class="order-total">$${parseFloat(order.total).toFixed(2)}</span>
        <span id="action-btn-${order.id}">${actionBtn}</span>
      </div>
    </div>
  `
}

async function nextStatus(orderId, currentStatus) {
  const currentIndex = STATUS_CYCLE.indexOf(currentStatus)
  if (currentIndex === STATUS_CYCLE.length - 1) return
  const next = STATUS_CYCLE[currentIndex + 1]

  // block advance to delivered if cash and unpaid
  if (next === 'delivered') {
    const payBadge = document.getElementById(`pay-badge-${orderId}`)
    if (payBadge && payBadge.textContent === 'Pending') {
      alert('This order has not been paid yet. Please confirm payment before marking as delivered.')
      return
    }
  }

  await fetch(`/api/orders/${orderId}/status`, {
    method:  'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify({ status: next })
  })

  document.getElementById(`status-badge-${orderId}`).className  = `badge ${STATUS_BADGES[next]}`
  document.getElementById(`status-badge-${orderId}`).textContent = STATUS_LABELS[next]

  if (next === 'delivered') {
    // check if paid — if so show remove button
    const payBadge = document.getElementById(`pay-badge-${orderId}`)
    if (payBadge && payBadge.textContent === 'Paid') {
      document.getElementById(`action-btn-${orderId}`).innerHTML =
        `<button class="remove-btn" onclick="removeCard(${orderId})">Remove</button>`
    } else {
      document.getElementById(`status-btn-${orderId}`).textContent = 'Done'
    }
  } else {
    document.getElementById(`status-btn-${orderId}`).textContent = 'Advance →'
    document.getElementById(`status-btn-${orderId}`).onclick = () => nextStatus(orderId, next)
  }
}

async function confirmCash(orderId) {
  await fetch(`/api/orders/${orderId}/payment`, {
    method:  'PATCH',
    headers: { 'Content-Type': 'application/json' }
  })

  document.getElementById(`pay-badge-${orderId}`).className  = 'badge badge-paid'
  document.getElementById(`pay-badge-${orderId}`).textContent = 'Paid'
  document.getElementById(`cash-btn-${orderId}`).innerHTML    = ''

  // if already delivered show remove button
  const statusBadge = document.getElementById(`status-badge-${orderId}`)
  if (statusBadge && statusBadge.textContent === 'Delivered') {
    document.getElementById(`action-btn-${orderId}`).innerHTML =
      `<button class="remove-btn" onclick="removeCard(${orderId})">Remove</button>`
  }
}

function removeCard(orderId) {
  const card = document.getElementById(`order-${orderId}`)
  if (card) card.remove()
}

async function loadHistory() {
  const date    = document.getElementById('filter-date').value
  const status  = document.getElementById('filter-status').value
  const payment = document.getElementById('filter-payment').value

  const params = new URLSearchParams()
  if (date)    params.append('date',           date)
  if (status)  params.append('status',         status)
  if (payment) params.append('payment_status', payment)

  const res    = await fetch(`/api/orders/history?${params}`)
  const orders = await res.json()
  const tbody  = document.getElementById('history-body')

  if (orders.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-state">No orders found.</td></tr>'
    return
  }

  tbody.innerHTML = orders.map(order => {
    const items       = typeof order.items === 'string' ? JSON.parse(order.items) : order.items
    const statusBadge = STATUS_BADGES[order.status] || 'badge-new'
    const statusLabel = STATUS_LABELS[order.status] || order.status
    const payBadge    = order.payment_status === 'paid' ? 'badge-paid' : 'badge-pending'
    const payLabel    = order.payment_status === 'paid' ? 'Paid' : 'Pending'
    const methodLabel = order.payment_method === 'cash' ? 'Cash'
      : order.payment_method === 'stripe' ? 'Card'
      : order.payment_method || '—'

    return `
      <tr>
        <td>#${String(order.id).padStart(3, '0')}</td>
        <td>${formatItems(items)}</td>
        <td>$${parseFloat(order.total).toFixed(2)}</td>
        <td><span class="badge ${statusBadge}">${statusLabel}</span></td>
        <td><span class="badge ${payBadge}">${payLabel}</span></td>
        <td>${methodLabel}</td>
        <td>${formatDate(order.created_at)} ${formatTime(order.created_at)}</td>
      </tr>
    `
  }).join('')
}

function clearHistoryFilters() {
  document.getElementById('filter-date').value    = ''
  document.getElementById('filter-status').value  = ''
  document.getElementById('filter-payment').value = ''
  loadHistory()
}

async function loadMenu() {
  const res   = await fetch('/api/menu')
  const items = await res.json()
  const tbody = document.getElementById('menu-body')

  tbody.innerHTML = items.map(item => `
    <tr class="${item.available ? '' : 'unavailable'}" id="menu-row-${item.id}">
      <td>${item.name}</td>
      <td>${item.category_name}</td>
      <td>
        <input class="price-input" type="number" value="${item.price}" id="price-${item.id}" step="0.50" min="0">
        <button class="save-price-btn" onclick="savePrice('${item.id}')">Save</button>
      </td>
      <td>${item.available ? 'Available' : 'Unavailable'}</td>
      <td>
        <button class="toggle-btn ${item.available ? 'active' : 'inactive'}"
                onclick="toggleItem('${item.id}', this)">
          ${item.available ? 'Disable' : 'Enable'}
        </button>
      </td>
    </tr>
  `).join('')
}

async function toggleItem(itemId, btn) {
  await fetch(`/api/menu/${itemId}/toggle`, { method: 'PATCH' })
  const row         = document.getElementById(`menu-row-${itemId}`)
  const isDisabling = btn.textContent.trim() === 'Disable'
  btn.textContent   = isDisabling ? 'Enable' : 'Disable'
  btn.className     = `toggle-btn ${isDisabling ? 'inactive' : 'active'}`
  row.className     = isDisabling ? 'unavailable' : ''
  row.cells[3].textContent = isDisabling ? 'Unavailable' : 'Available'
}

async function savePrice(itemId) {
  const price = document.getElementById(`price-${itemId}`).value
  await fetch(`/api/menu/${itemId}/price`, {
    method:  'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify({ price })
  })
  alert(`Price updated to $${parseFloat(price).toFixed(2)}`)
}

loadOrders()
setInterval(loadOrders, 30000)