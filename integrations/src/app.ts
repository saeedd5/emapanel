// emapanel/integrations/src/app.ts
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import toolRouter from './core/tool.router';

const app = express();

app.use(helmet());
app.use(cors({ origin: '*' }));

// پارسرهای فوق‌سریع استاندارد (بدون مسدود کردن جریان درخواست)
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.text({ type: '*/*' }));

app.use(morgan('dev'));

app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok', service: 'integrations-service', timestamp: new Date() });
});

app.use('/api/v1/integrations', toolRouter);

export default app;
