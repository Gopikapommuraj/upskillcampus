// FoodDeliverySystem.js
const express = require('express');
const bodyParser = require('body-parser');
const mysql = require('mysql2');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const app = express();

// ---------- Database Connection ----------
const db = mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: 'your_password',  // <-- Replace with your MySQL password
    database: 'food_delivery'
});

db.connect(err => {
    if (err) throw err;
    console.log('Connected to MySQL database');
});

// ---------- Middleware ----------
app.use(bodyParser.json());
app.use(express.urlencoded({ extended: true }));

// ---------- Serve Frontend ----------
app.get('/', (req, res) => {
    const html = `
<!DOCTYPE html>
<html>
<head>
    <title>Food Delivery App</title>
    <style>
        body { font-family: Arial; margin: 20px; }
        input, button, select { margin: 5px; padding: 5px; }
        ul { list-style: none; padding: 0; }
    </style>
</head>
<body>
    <h1>Food Delivery App</h1>

    <h2>User / Restaurant Registration/Login</h2>
    <input id="name" placeholder="Name"><br>
    <input id="email" placeholder="Email"><br>
    <input id="password" placeholder="Password" type="password"><br>
    <select id="role">
        <option value="user">User</option>
        <option value="restaurant">Restaurant</option>
    </select><br>
    <button onclick="register()">Register</button>
    <button onclick="login()">Login</button>
    <p id="message"></p>

    <h2>Restaurants</h2>
    <button onclick="listRestaurants()">List Restaurants</button>
    <ul id="restaurant-list"></ul>

    <script>
        let token = '';

        async function register() {
            const res = await fetch('http://localhost:3000/api/auth/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: document.getElementById('name').value,
                    email: document.getElementById('email').value,
                    password: document.getElementById('password').value,
                    role: document.getElementById('role').value
                })
            });
            const data = await res.json();
            document.getElementById('message').innerText = data.message;
        }

        async function login() {
            const res = await fetch('http://localhost:3000/api/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email: document.getElementById('email').value,
                    password: document.getElementById('password').value
                })
            });
            const data = await res.json();
            document.getElementById('message').innerText = data.message;
            if(data.token) token = data.token;
        }

        async function listRestaurants() {
            const res = await fetch('http://localhost:3000/api/restaurants/list');
            const restaurants = await res.json();
            const list = document.getElementById('restaurant-list');
            list.innerHTML = '';
            restaurants.forEach(r => {
                const li = document.createElement('li');
                li.textContent = r.name + ' (' + r.location + ')';
                list.appendChild(li);
            });
        }
    </script>
</body>
</html>
    `;
    res.send(html);
});

// ---------- Authentication Routes ----------
app.post('/api/auth/register', (req, res) => {
    const { name, email, password, role } = req.body;
    const hashed = bcrypt.hashSync(password, 8);
    const sql = 'INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)';
    db.query(sql, [name, email, hashed, role], (err, result) => {
        if(err) return res.status(500).json({ message: err.message });
        res.json({ message: 'Registered successfully', id: result.insertId });
    });
});

app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body;
    const sql = 'SELECT * FROM users WHERE email = ?';
    db.query(sql, [email], (err, users) => {
        if(err) return res.status(500).json({ message: err.message });
        if(users.length===0) return res.status(404).json({ message: 'User not found' });
        const user = users[0];
        if(!bcrypt.compareSync(password, user.password)) return res.status(401).json({ message: 'Invalid password' });
        const token = jwt.sign({ id: user.id, role: user.role }, 'secretkey', { expiresIn: '1h' });
        res.json({ message: 'Login successful', token });
    });
});

// ---------- Restaurant Routes ----------
app.post('/api/restaurants/add', (req, res) => {
    const { name, location, ownerId } = req.body;
    const sql = 'INSERT INTO restaurants (name, location, owner_id) VALUES (?, ?, ?)';
    db.query(sql, [name, location, ownerId], (err, result) => {
        if(err) return res.status(500).json({ message: err.message });
        res.json({ message: 'Restaurant added', id: result.insertId });
    });
});

app.get('/api/restaurants/list', (req, res) => {
    const sql = 'SELECT * FROM restaurants';
    db.query(sql, (err, results) => {
        if(err) return res.status(500).json({ message: err.message });
        res.json(results);
    });
});

// ---------- Food Item Routes ----------
app.post('/api/foods/add', (req, res) => {
    const { name, price, restaurantId } = req.body;
    const sql = 'INSERT INTO food_items (name, price, restaurant_id) VALUES (?, ?, ?)';
    db.query(sql, [name, price, restaurantId], (err, result) => {
        if(err) return res.status(500).json({ message: err.message });
        res.json({ message: 'Food item added', id: result.insertId });
    });
});

app.get('/api/foods/:restaurantId', (req, res) => {
    const { restaurantId } = req.params;
    const sql = 'SELECT * FROM food_items WHERE restaurant_id = ?';
    db.query(sql, [restaurantId], (err, results) => {
        if(err) return res.status(500).json({ message: err.message });
        res.json(results);
    });
});

// ---------- Order Routes ----------
app.post('/api/orders/place', (req, res) => {
    const { userId, restaurantId, items, total } = req.body;
    const sql = 'INSERT INTO orders (user_id, restaurant_id, items, total, status) VALUES (?, ?, ?, ?, ?)';
    db.query(sql, [userId, restaurantId, JSON.stringify(items), total, 'Pending'], (err, result) => {
        if(err) return res.status(500).json({ message: err.message });
        res.json({ message: 'Order placed', id: result.insertId });
    });
});

app.post('/api/orders/update', (req, res) => {
    const { orderId, status } = req.body;
    const sql = 'UPDATE orders SET status = ? WHERE id = ?';
    db.query(sql, [status, orderId], (err, result) => {
        if(err) return res.status(500).json({ message: err.message });
        res.json({ message: 'Order updated' });
    });
});

// ---------- Start Server ----------
const PORT = 3000;
app.listen(PORT, () => console.log(`Food Delivery System running on http://localhost:${PORT}`));
