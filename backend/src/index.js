require('dotenv').config();
const express = require('express');
const http = require('http');
const mongoose = require('mongoose');
const { Server } = require('socket.io');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');

const { errorHandler, requestLogger } = require('./middleware/auth');
const connectDB = require('./config/database');
const logger = require('./config/logger');
const { validateEnv } = require('./config/env');
const { verifyToken } = require('./config/jwt');
const User = require('./models/User');
const SecurityEvent = require('./models/SecurityEvent');

const authRoutes = require('./routes/auth');
const applicationRoutes = require('./routes/applications');
const eventRoutes = require('./routes/events');
const scanRoutes = require('./routes/scan');
const monitorRoutes = require('./routes/monitor');
const threatIntelRoutes = require('./routes/threatIntel');
const networkMonitorRoutes = require('./routes/networkMonitor');
const organizationRoutes = require('./routes/organizations');
const reportRoutes = require('./routes/reports');

const app = express();
const server = http.createServer(app);

const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:3000,http://localhost:3001').split(',').map(o => o.trim()).filter(Boolean);
const isOriginAllowed = (origin) => !origin || allowedOrigins.includes(origin);

const io = new Server(server, {
  cors: { origin: allowedOrigins, methods: ['GET', 'POST'], credentials: true },
});
app.set('io', io);

io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Authentication required'));
    const decoded = verifyToken(token);
    const user = await User.findById(decoded.sub || decoded.id);
    if (!user || !user.isActive) return next(new Error('Account unavailable'));
    socket.user = { id: user._id.toString(), organization: user.organization ? user.organization.toString() : null, role: user.role };
    next();
  } catch { next(new Error('Invalid token')); }
});

let connectedClients = 0;
io.on('connection', (socket) => {
  connectedClients++;
  const org = socket.user?.organization;
  if (org) socket.join(`org:${org}`);
  logger.info(`[WS] Client connected (${connectedClients} total): ${socket.id}`);
  socket.on('disconnect', () => { connectedClients--; logger.info(`[WS] Client disconnected (${connectedClients} total): ${socket.id}`); });
});

app.use(helmet());
app.use(cors({
  origin: (origin, cb) => cb(null, isOriginAllowed(origin)),
  credentials: true,
}));
app.disable('x-powered-by');

const generalLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10),
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '300', 10),
  standardHeaders: true, legacyHeaders: false,
});
const authLimiter = rateLimit({
  windowMs: parseInt(process.env.AUTH_RATE_LIMIT_WINDOW_MS || '900000', 10),
  max: parseInt(process.env.AUTH_RATE_LIMIT_MAX_REQUESTS || '30', 10),
  standardHeaders: true, legacyHeaders: false,
  message: { success: false, message: 'Too many authentication attempts; try again later' },
});
app.use('/api/', generalLimiter);
app.use('/api/auth', authLimiter);

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(requestLogger);

app.get('/health', (req, res) => {
  res.json({ status: mongoose.connection.readyState === 1 ? 'OK' : 'DEGRADED', timestamp: new Date().toISOString(), wsClients: connectedClients });
});

app.use('/api/auth', authRoutes);
app.use('/api/applications', applicationRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/scan', scanRoutes);
app.use('/api/monitor', monitorRoutes);
app.use('/api/threat-intel', threatIntelRoutes);
app.use('/api/network', networkMonitorRoutes);
app.use('/api/organizations', organizationRoutes);
app.use('/api/reports', reportRoutes);

app.use((req, res) => res.status(404).json({ success: false, message: 'Route not found' }));
app.use(errorHandler);

const PORT = process.env.BACKEND_PORT || 5004;
let threatIntel = null;
let retentionTimer = null;
async function runRetentionCleanup() {
  const days = parseInt(process.env.EVENT_RETENTION_DAYS || '0', 10);
  if (!days || days <= 0) return;
  try {
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const r = await SecurityEvent.deleteMany({ createdAt: { $lt: cutoff } });
    logger.info(`Retention cleanup deleted ${r.deletedCount} events older than ${days}d`);
  } catch (e) { logger.error(`Retention cleanup failed: ${e.message}`); }
}

const startServer = async () => {
  validateEnv();
  await connectDB();
  const service = require('./services/threatIntelService');
  service.setIo(io);
  threatIntel = service;
  threatIntel.startPolling();
  retentionTimer = setInterval(runRetentionCleanup, 24 * 60 * 60 * 1000);
  if (retentionTimer.unref) retentionTimer.unref();
  server.listen(PORT, () => {
    logger.info(`BlackNode Sentinel backend running on port ${PORT}`);
    logger.info(`WebSocket server ready (org-scoped rooms)`);
    logger.info(`Threat Intel poller started`);
  });
  const shutdown = async (signal) => {
    logger.info(`${signal} received; shutting down gracefully`);
    try { threatIntel?.stopPolling(); if (retentionTimer) clearInterval(retentionTimer); io.close(); server.close(); await mongoose.disconnect(); } catch {}
    process.exit(0);
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
};

if (require.main === module) {
  startServer().catch(error => { logger.error(`Failed to start server: ${error.message}`); process.exit(1); });
}
module.exports = { app, server, io, startServer };
