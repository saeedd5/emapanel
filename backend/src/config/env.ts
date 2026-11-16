//emapanel/backend/src/config/env.ts
import dotenv from 'dotenv';
dotenv.config();

export const ENV = {
  PORT: process.env.PORT ? parseInt(process.env.PORT, 10) : 4099,
  NODE_ENV: process.env.NODE_ENV || 'development',
  DATABASE_URL: process.env.DATABASE_URL || '',
  REDIS_URL: process.env.REDIS_URL || 'redis://localhost:6379',
  
  // 🔑 تمدید اعتبار توکن‌ها به ۳۰ روز برای ماندگاری کامل لاگین
  JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET || 'access-secret',
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || 'refresh-secret',
  JWT_ACCESS_EXPIRES_IN: process.env.JWT_ACCESS_EXPIRES_IN || '30d',
  JWT_REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || '90d',
  
  DOGRAH_API_URL: process.env.DOGRAH_API_URL || 'https://voice.emait.online',
  DOGRAH_API_KEY: process.env.DOGRAH_API_KEY || '',
  
  SMS_PROVIDER: process.env.SMS_PROVIDER || 'farazsms',
  FARAZSMS_API_KEY: process.env.FARAZSMS_API_KEY || 'jDkmlXkkKBzavjI6k5T25538PcYyCfeivglcL8ORUqYnYqbuUm',
  FARAZSMS_ORIGINATOR: process.env.FARAZSMS_ORIGINATOR || '+983000505',
  FARAZSMS_PATTERN_CODE: process.env.FARAZSMS_PATTERN_CODE || 'sgz09UJ73i',
  OTP_VOICE_AGENT_URL: process.env.OTP_VOICE_AGENT_URL || '',
  OTP_VOICE_CALLER_ID: process.env.OTP_VOICE_CALLER_ID || '200',
  TELEGRAM_USER_BOT_TOKEN: process.env.TELEGRAM_USER_BOT_TOKEN || '',
  TELEGRAM_USER_BOT_USERNAME: (process.env.TELEGRAM_USER_BOT_USERNAME || '').replace(/^@/, ''),
};
