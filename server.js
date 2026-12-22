import path from 'path';
import { pathToFileURL } from 'node:url';
import express from 'express';
import dotenv from 'dotenv';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import morgan from 'morgan';

import { connectDB } from './config/db.js';
import authRoutes from './routes/authRoutes.js';
import itemRoutes from './routes/itemRoutes.js';
import claimRoutes from './routes/claimRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import { getStats } from './controllers/itemController.js';
import { notFound, errorHandler } from './middleware/errorMiddleware.js';

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const publicPath = path.resolve('public');

// Security and utility middleware
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false
  })
);
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(cookieParser());

if (process.env.NODE_ENV !== 'production' && process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

// Serve public static frontend assets
app.use(express.static(publicPath));

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/items', itemRoutes);
app.use('/api/claims', claimRoutes);
app.use('/api/admin', adminRoutes);
app.get('/api/stats', getStats);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: 'CampusFind Portal API'
  });
});

// API 404 handler
app.use(notFound);

// Central error handler
app.use(errorHandler);

// Friendly HTML page fallback for non-API requests (direct page access)
app.get('*', (req, res, next) => {
  if (req.originalUrl.startsWith('/api')) {
    return next();
  }
  res.sendFile(path.join(publicPath, 'index.html'));
});

// Safe development-only helper to provision the demo accounts used by the app and viva demos
export const ensureDemoAccounts = async () => {
  try {
    const User = (await import('./models/User.js')).default;

    const adminEmail = (process.env.INITIAL_ADMIN_EMAIL || 'admin@campusfind.edu').toLowerCase().trim();
    const existingAdmin = await User.findOne({ email: adminEmail });
    if (!existingAdmin) {
      const password = process.env.INITIAL_ADMIN_PASSWORD || 'AdminPass123!';
      const passwordHash = await User.hashPassword(password);
      await User.create({
        name: process.env.INITIAL_ADMIN_NAME || 'Campus Administrator',
        email: adminEmail,
        passwordHash,
        role: 'admin'
      });
      console.log(`[Auth] Initial administrator account created: ${adminEmail}`);
    }

    const studentEmail = 'alex.student@campusfind.edu';
    const existingStudent = await User.findOne({ email: studentEmail });
    if (!existingStudent) {
      const passwordHash = await User.hashPassword('StudentPass123!');
      await User.create({
        name: 'Alex Morgan',
        email: studentEmail,
        passwordHash,
        role: 'student'
      });
      console.log(`[Auth] Demo student account created: ${studentEmail}`);
    }
  } catch (e) {
    console.warn('[Auth] Could not initialize default demo accounts:', e.message);
  }
};

// Connect to MongoDB and listen
const startServer = async () => {
  try {
    await connectDB();
    await ensureDemoAccounts();
    app.listen(PORT, () => {
      console.log(`====================================================`);
      console.log(`🚀 CampusFind Server running in ${process.env.NODE_ENV || 'development'} mode`);
      console.log(`🌐 Portal Web Interface: http://localhost:${PORT}`);
      console.log(`📡 REST API Endpoint:    http://localhost:${PORT}/api`);
      console.log(`====================================================`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startServer();
}

export default app;
