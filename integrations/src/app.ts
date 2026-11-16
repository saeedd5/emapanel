// emapanel/integrations/src/app.ts
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import toolRouter from './core/tool.router';

const app = express();
app.set('trust proxy', 1);

app.use(helmet());

const allowedOrigins = [
  'https://panel.emait.ir',
  'https://emait.ir',
  'https://www.emait.ir',
  'http://localhost:4098',
  'http://localhost:5173',
  'http://localhost:3000',
];

app.use(
  cors({
    origin: (origin, callback) => {
      // درخواست‌های سرور-به-سرور مثل داگراه و curl فاقد Origin هستند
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
  })
);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(express.text({ type: '*/*', limit: '1mb' }));

app.use(morgan('dev'));

app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok', service: 'integrations-service', timestamp: new Date() });
});

app.use('/api/v1/integrations', toolRouter);

export default app;