import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';

import authRoutes from './modules/auth/auth.routes';
import telephonyRoutes from './modules/telephony/telephony.routes';
import reportsRoutes from './modules/reports/reports.routes';
import adminRoutes from './modules/admin/admin.routes';
import assistantRoutes from './modules/assistants/assistants.routes';
import integrationsRoutes from './modules/integrations/integrations.routes';
import billingRoutes from './modules/billing/billing.routes'; // روت مارکت‌پلیس و پرداخت
import { errorHandler } from './middlewares/error.middleware';
import contactsRoutes from './modules/contacts/contacts.routes';
import bookingRoutes from './modules/booking/booking.routes';
import monitoringRoutes from './modules/monitoring/monitoring.routes';

const app = express();

app.use(helmet({ crossOriginResourcePolicy: false }));

const allowedOrigins = [
  'https://panel.emait.ir',
  'http://localhost:4098',
  'http://localhost:5173',
  'http://localhost:3000',
  'http://127.0.0.1:4098',
];

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (
        allowedOrigins.includes(origin) ||
        origin.startsWith('http://localhost') ||
        origin.startsWith('http://127.0.0.1')
      ) {
        return callback(null, true);
      }
      return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan('dev'));

app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok', timestamp: new Date() });
});

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/telephony', telephonyRoutes);
app.use('/api/v1/reports', reportsRoutes);
app.use('/api/v1/admin', adminRoutes);
app.use('/api/v1/assistants', assistantRoutes);
// app.use('/api/v1/integrations', integrationRoutes);
app.use('/api/v1/assistant-plugins', integrationsRoutes);
app.use('/api/v1/billing', billingRoutes); // روت مالی
app.use('/api/v1/contacts', contactsRoutes);
app.use('/api/v1/booking', bookingRoutes);
app.use('/api/v1', monitoringRoutes);

app.use(errorHandler);

export default app;
