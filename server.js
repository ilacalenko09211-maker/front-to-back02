const express = require('express');
const cors = require('cors');
const { nanoid } = require('nanoid');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const swaggerJsdoc = require('swagger-jsdoc');
const swaggerUi = require('swagger-ui-express');

const app = express();
const port = 3000;

// JWT (Практика 8–9)
const ACCESS_SECRET = process.env.ACCESS_SECRET || 'access_secret';
const REFRESH_SECRET = process.env.REFRESH_SECRET || 'refresh_secret';
const ACCESS_EXPIRES_IN = '15m';
const REFRESH_EXPIRES_IN = '7d';

// In-memory storage (для практики; в реальном проекте — БД)
let users = [];
let products = [];
// Хранилище refresh-токенов (Практика 9)
const refreshTokens = new Set();

// Сид первого админа для теста RBAC (Практика 11). В продакшене — через БД.
async function seedAdminIfEmpty() {
  if (users.length > 0) return;
  users.push({
    id: nanoid(),
    email: 'admin@test.com',
    first_name: 'Admin',
    last_name: 'Test',
    hashedPassword: await hashPassword('admin123'),
    role: 'admin',
    blocked: false,
  });
  console.log('Создан тестовый администратор: admin@test.com / admin123');
}

const swaggerOptions = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'API Auth & Products',
      version: '1.0.0',
      description: 'API для аутентификации и управления товарами (Практика 7)',
    },
    servers: [
      {
        url: `http://localhost:${port}`,
        description: 'Локальный сервер',
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
    },
  },
  apis: ['./server.js'],
};

// --- Вспомогательные функции ---
function findUserByEmail(email) {
  return users.find((u) => u.email === email);
}

function findUserById(id) {
  return users.find((u) => u.id === id);
}

function findUserOr404(email, res) {
  const user = findUserByEmail(email);
  if (!user) {
    res.status(404).json({ error: 'user not found' });
    return null;
  }
  return user;
}

function findProductById(id) {
  return products.find((p) => p.id === id);
}

function findProductOr404(id, res) {
  const product = findProductById(id);
  if (!product) {
    res.status(404).json({ error: 'product not found' });
    return null;
  }
  return product;
}

async function hashPassword(password) {
  const rounds = 10;
  return bcrypt.hash(password, rounds);
}

async function verifyPassword(password, passwordHash) {
  return bcrypt.compare(password, passwordHash);
}

// --- Генерация токенов (Практика 9) ---
function generateAccessToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role || 'user' },
    ACCESS_SECRET,
    { expiresIn: ACCESS_EXPIRES_IN }
  );
}

function generateRefreshToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role || 'user' },
    REFRESH_SECRET,
    { expiresIn: REFRESH_EXPIRES_IN }
  );
}

// --- JWT middleware (Практика 8) ---
function authMiddleware(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Missing or invalid Authorization header' });
  }
  try {
    const payload = jwt.verify(token, ACCESS_SECRET);
    req.user = payload;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

// --- RBAC (Практика 11) ---
function roleMiddleware(allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    next();
  };
}

function toUserResponse(u) {
  const { hashedPassword, ...rest } = u;
  return { ...rest, role: rest.role || 'user', blocked: rest.blocked || false };
}

// --- Swagger & middleware ---
const swaggerSpec = swaggerJsdoc(swaggerOptions);
app.use(cors({ origin: true, credentials: true }));
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
app.use(express.json());
app.use((req, res, next) => {
  res.on('finish', () => {
    console.log(
      `[${new Date().toISOString()}] [${req.method}] ${res.statusCode} ${req.path}`
    );
    if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
      const body = { ...req.body };
      if (body.password) body.password = '***';
      if (body.refreshToken) body.refreshToken = '***';
      console.log('Body:', body);
    }
  });
  next();
});

// ==================== AUTH ====================

/**
 * @swagger
 * /api/auth/register:
 *   post:
 *     summary: Регистрация пользователя
 *     description: Создает нового пользователя с хешированным паролем (логин — email)
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - password
 *               - first_name
 *               - last_name
 *             properties:
 *               email:
 *                 type: string
 *                 example: ivan@example.com
 *               password:
 *                 type: string
 *                 example: qwerty123
 *               first_name:
 *                 type: string
 *                 example: Иван
 *               last_name:
 *                 type: string
 *                 example: Иванов
 *               role:
 *                 type: string
 *                 enum: [user, seller]
 *                 description: По умолчанию user. admin через регистрацию задать нельзя.
 *     responses:
 *       201:
 *         description: Пользователь успешно создан
 *       400:
 *         description: Некорректные данные или email уже занят
 */
app.post('/api/auth/register', async (req, res) => {
  const { email, password, first_name, last_name, role: bodyRole } = req.body;
  if (!email || !password || !first_name || !last_name) {
    return res
      .status(400)
      .json({ error: 'email, password, first_name and last_name are required' });
  }
  if (findUserByEmail(email)) {
    return res.status(400).json({ error: 'user with this email already exists' });
  }
  // При регистрации можно указать только user или seller; admin — только через админа/сид
  const allowedRoles = ['user', 'seller'];
  const role = allowedRoles.includes(bodyRole) ? bodyRole : 'user';
  const newUser = {
    id: nanoid(),
    email,
    first_name: String(first_name),
    last_name: String(last_name),
    hashedPassword: await hashPassword(password),
    role,
    blocked: false,
  };
  users.push(newUser);
  res.status(201).json(toUserResponse(newUser));
});

/**
 * @swagger
 * /api/auth/login:
 *   post:
 *     summary: Авторизация пользователя
 *     description: Вход по email и паролю
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - password
 *             properties:
 *               email:
 *                 type: string
 *                 example: ivan@example.com
 *               password:
 *                 type: string
 *                 example: qwerty123
 *     responses:
 *       200:
 *         description: Успешная авторизация
 *       400:
 *         description: Отсутствуют обязательные поля
 *       401:
 *         description: Неверные учетные данные
 *       404:
 *         description: Пользователь не найден
 */
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'email and password are required' });
  }
  const user = findUserOr404(email, res);
  if (!user) return;
  if (user.blocked) {
    return res.status(403).json({ error: 'User is blocked' });
  }
  const isAuthenticated = await verifyPassword(password, user.hashedPassword);
  if (!isAuthenticated) {
    return res.status(401).json({ error: 'not authenticated' });
  }
  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user);
  refreshTokens.add(refreshToken);
  res.status(200).json({ accessToken, refreshToken });
});

/**
 * @swagger
 * /api/auth/refresh:
 *   post:
 *     summary: Обновление токенов
 *     description: По refresh-токену выдаёт новую пару accessToken и refreshToken (ротация)
 *     tags: [Auth]
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               refreshToken:
 *                 type: string
 *     responses:
 *       200:
 *         description: Новая пара токенов
 *       400:
 *         description: refreshToken не передан
 *       401:
 *         description: Неверный или истёкший refresh-токен
 */
app.post('/api/auth/refresh', (req, res) => {
  const refreshToken = req.body?.refreshToken ?? req.headers['x-refresh-token'];
  if (!refreshToken) {
    return res.status(400).json({ error: 'refreshToken is required' });
  }
  if (!refreshTokens.has(refreshToken)) {
    return res.status(401).json({ error: 'Invalid refresh token' });
  }
  try {
    const payload = jwt.verify(refreshToken, REFRESH_SECRET);
    const user = findUserById(payload.sub);
    if (!user || user.blocked) {
      return res.status(401).json({ error: 'User not found or blocked' });
    }
    refreshTokens.delete(refreshToken);
    const newAccessToken = generateAccessToken(user);
    const newRefreshToken = generateRefreshToken(user);
    refreshTokens.add(newRefreshToken);
    res.json({ accessToken: newAccessToken, refreshToken: newRefreshToken });
  } catch (err) {
    refreshTokens.delete(refreshToken);
    return res.status(401).json({ error: 'Invalid or expired refresh token' });
  }
});

/**
 * @swagger
 * /api/auth/me:
 *   get:
 *     summary: Текущий пользователь
 *     description: Возвращает объект авторизованного пользователя (требуется Bearer JWT)
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Объект пользователя
 *       401:
 *         description: Нет или неверный токен
 *       404:
 *         description: Пользователь не найден
 */
app.get('/api/auth/me', authMiddleware, (req, res) => {
  const user = findUserById(req.user.sub);
  if (!user) {
    return res.status(404).json({ error: 'user not found' });
  }
  res.json(toUserResponse(user));
});

// ==================== USERS (Практика 11, только admin) ====================

function findUserByIdOr404(id, res) {
  const user = users.find((u) => u.id === id);
  if (!user) {
    res.status(404).json({ error: 'user not found' });
    return null;
  }
  return user;
}

/**
 * @swagger
 * /api/users:
 *   get:
 *     summary: Список пользователей (только admin)
 *     tags: [Users]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Список пользователей }
 *       403: { description: Forbidden }
 */
app.get('/api/users', authMiddleware, roleMiddleware(['admin']), (req, res) => {
  res.json(users.map(toUserResponse));
});

/**
 * @swagger
 * /api/users/{id}:
 *   get:
 *     summary: Пользователь по id (только admin)
 *     tags: [Users]
 *     security: [{ bearerAuth: [] }]
 */
app.get('/api/users/:id', authMiddleware, roleMiddleware(['admin']), (req, res) => {
  const user = findUserByIdOr404(req.params.id, res);
  if (!user) return;
  res.json(toUserResponse(user));
});

/**
 * @swagger
 * /api/users/{id}:
 *   put:
 *     summary: Обновить пользователя (только admin)
 *     tags: [Users]
 *     security: [{ bearerAuth: [] }]
 */
app.put('/api/users/:id', authMiddleware, roleMiddleware(['admin']), (req, res) => {
  const user = findUserByIdOr404(req.params.id, res);
  if (!user) return;
  const { first_name, last_name, email, role } = req.body;
  if (first_name !== undefined) user.first_name = String(first_name);
  if (last_name !== undefined) user.last_name = String(last_name);
  if (email !== undefined) user.email = String(email);
  if (role !== undefined && ['user', 'seller', 'admin'].includes(role)) user.role = role;
  res.json(toUserResponse(user));
});

/**
 * @swagger
 * /api/users/{id}:
 *   delete:
 *     summary: Заблокировать пользователя (только admin)
 *     tags: [Users]
 *     security: [{ bearerAuth: [] }]
 */
app.delete('/api/users/:id', authMiddleware, roleMiddleware(['admin']), (req, res) => {
  const user = findUserByIdOr404(req.params.id, res);
  if (!user) return;
  user.blocked = true;
  res.json({ message: 'user blocked', user: toUserResponse(user) });
});

/**
 * @swagger
 * /api/protected-route:
 *   get:
 *     summary: Демо — только seller и admin
 *     description: Маршрут для проверки RBAC (доступ продавцу и администратору)
 *     tags: [RBAC]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: OK
 *       401:
 *         description: Нет или неверный токен
 *       403:
 *         description: Forbidden (роль user)
 */
app.get('/api/protected-route', authMiddleware, roleMiddleware(['seller', 'admin']), (req, res) => {
  res.json({ message: 'Protected route for seller or admin', user: req.user });
});

/**
 * @swagger
 * /api/protected-admin-route:
 *   get:
 *     summary: Демо — только admin
 *     description: Маршрут для проверки RBAC (доступ только администратору)
 *     tags: [RBAC]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: OK
 *       401:
 *         description: Нет или неверный токен
 *       403:
 *         description: Forbidden (роль user или seller)
 */
app.get('/api/protected-admin-route', authMiddleware, roleMiddleware(['admin']), (req, res) => {
  res.json({ message: 'Admin only route', user: req.user });
});

// ==================== PRODUCTS ====================

/**
 * @swagger
 * /api/products:
 *   post:
 *     summary: Создать товар
 *     tags: [Products]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - title
 *               - category
 *               - description
 *               - price
 *             properties:
 *               title:
 *                 type: string
 *               category:
 *                 type: string
 *               description:
 *                 type: string
 *               price:
 *                 type: number
 *     responses:
 *       201:
 *         description: Товар создан
 *       400:
 *         description: Некорректные данные
 */
app.post('/api/products', authMiddleware, roleMiddleware(['seller', 'admin']), (req, res) => {
  const { title, category, description, price } = req.body;
  if (!title || !category || description === undefined || price === undefined) {
    return res
      .status(400)
      .json({ error: 'title, category, description and price are required' });
  }
  const newProduct = {
    id: nanoid(),
    title: String(title),
    category: String(category),
    description: String(description),
    price: Number(price),
  };
  products.push(newProduct);
  res.status(201).json(newProduct);
});

/**
 * @swagger
 * /api/products:
 *   get:
 *     summary: Получить список товаров (user, seller, admin)
 *     tags: [Products]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Список товаров
 */
app.get('/api/products', authMiddleware, roleMiddleware(['user', 'seller', 'admin']), (req, res) => {
  res.status(200).json(products);
});

/**
 * @swagger
 * /api/products/{id}:
 *   get:
 *     summary: Получить товар по id
 *     tags: [Products]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Товар найден
 *       401:
 *         description: Требуется авторизация
 *       404:
 *         description: Товар не найден
 */
app.get('/api/products/:id', authMiddleware, roleMiddleware(['user', 'seller', 'admin']), (req, res) => {
  const product = findProductOr404(req.params.id, res);
  if (!product) return;
  res.status(200).json(product);
});

/**
 * @swagger
 * /api/products/{id}:
 *   put:
 *     summary: Обновить параметры товара
 *     tags: [Products]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               title:
 *                 type: string
 *               category:
 *                 type: string
 *               description:
 *                 type: string
 *               price:
 *                 type: number
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Товар обновлен
 *       401:
 *         description: Требуется авторизация
 *       404:
 *         description: Товар не найден
 */
app.put('/api/products/:id', authMiddleware, roleMiddleware(['seller', 'admin']), (req, res) => {
  const product = findProductOr404(req.params.id, res);
  if (!product) return;
  const { title, category, description, price } = req.body;
  if (title !== undefined) product.title = String(title);
  if (category !== undefined) product.category = String(category);
  if (description !== undefined) product.description = String(description);
  if (price !== undefined) product.price = Number(price);
  res.status(200).json(product);
});

/**
 * @swagger
 * /api/products/{id}:
 *   delete:
 *     summary: Удалить товар
 *     tags: [Products]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Товар удален
 *       401:
 *         description: Требуется авторизация
 *       404:
 *         description: Товар не найден
 */
app.delete('/api/products/:id', authMiddleware, roleMiddleware(['admin']), (req, res) => {
  const index = products.findIndex((p) => p.id === req.params.id);
  if (index === -1) {
    return res.status(404).json({ error: 'product not found' });
  }
  products.splice(index, 1);
  res.status(200).json({ message: 'product deleted' });
});

// --- Запуск ---
seedAdminIfEmpty().then(() => {
  app.listen(port, () => {
    console.log(`Сервер запущен на http://localhost:${port}`);
    console.log(`Swagger UI: http://localhost:${port}/api-docs`);
  });
});
