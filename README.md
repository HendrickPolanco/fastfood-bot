# 🍔 FastFood Bot

A full-stack fast food ordering platform built with Node.js, Express, and Stripe.

This project allows customers to browse menu items, place orders, and complete payments through Stripe. The application demonstrates backend API development, payment integration, route organization, middleware usage, and database interaction.

---

## 🚀 Features

* Browse restaurant menu items
* Create and manage orders
* Secure payment processing with Stripe
* REST API architecture
* Express middleware implementation
* Database integration
* Responsive frontend interface
* Modular project structure

---

## 🛠️ Tech Stack

### Backend

* Node.js
* Express.js
* Stripe API

### Database

* SQL Database

### Frontend

* HTML
* CSS
* JavaScript

### Tools

* Git
* GitHub
* Postman

---

## 📂 Project Structure

```text
fastfood-bot/
│
├── middleware/
├── public/
├── routes/
│
├── db.js
├── stripe.js
├── menu.js
├── bot.js
├── index.js
├── package.json
└── README.md
```

---

## ⚙️ Installation

Clone the repository:

```bash
git clone https://github.com/HendrickPolanco/fastfood-bot.git
```

Navigate to the project:

```bash
cd fastfood-bot
```

Install dependencies:

```bash
npm install
```

Create a `.env` file:

```env
PORT=3000

STRIPE_SECRET_KEY=your_key_here

DATABASE_URL=your_database_connection
```

Start the development server:

```bash
npm run dev
```

Or:

```bash
npm start
```

---

## 💳 Stripe Integration

This application uses Stripe for payment processing.

Configure your Stripe keys in the `.env` file:

```env
STRIPE_SECRET_KEY=your_secret_key
```

---

## 📌 API Endpoints

### Menu

```http
GET /menu
```

Returns available menu items.

### Orders

```http
POST /orders
```

Creates a new order.

### Checkout

```http
POST /checkout
```

Creates a Stripe checkout session.

---

## 🎯 Learning Objectives

This project was built to practice:

* REST API design
* Backend architecture
* Payment gateway integration
* Middleware implementation
* Database operations
* Project organization
* Git and GitHub workflows

---

## 📸 Screenshots

Add screenshots of:

* Home page
* Menu page
* Cart page
* Stripe checkout page

---

## 👨‍💻 Author

Hendrick Polanco

GitHub:
https://github.com/HendrickPolanco

LinkedIn:
https://www.linkedin.com/in/hendrick-polanco

Portfolio:
https://your-portfolio-url.com

---

## 📄 License

This project is for educational and portfolio purposes.
