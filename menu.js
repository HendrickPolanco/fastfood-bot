const menu = {
    categories: [
      { id: '1', name: 'Burgers' },
      { id: '2', name: 'Combos' },
      { id: '3', name: 'Drinks' },
      { id: '4', name: 'Extras' }
    ],
    items: {
      '1': [
        { id: 'h1', name: 'Classic burger', price: 8 },
        { id: 'h2', name: 'Double burger',  price: 11 },
        { id: 'h3', name: 'BBQ burger',     price: 10 }
      ],
      '2': [
        { id: 'c1', name: 'Basic combo (burger + fries + drink)', price: 13 },
        { id: 'c2', name: 'Double combo (double + fries + drink)', price: 16 }
      ],
      '3': [
        { id: 'b1', name: 'Pepsi 500ml', price: 2 },
        { id: 'b2', name: 'Water',       price: 1 },
        { id: 'b3', name: 'Orange juice', price: 3 }
      ],
      '4': [
        { id: 'e1', name: 'Medium fries', price: 3 },
        { id: 'e2', name: 'Large fries',  price: 4 }
      ]
    }
  }
  
  module.exports = menu