# EMA Avatar + Dograh

نسخهٔ مینیمال برنامهٔ وب برای نمایش آواتار آماده و اتصال آن به دستیار صوتی Dograh.

## معماری

```text
myapp/
├── backend/       Node.js + TypeScript + Express + Prisma + PostgreSQL
├── frontend/      Vue 3 + TypeScript + Three.js + Vite
├── Dockerfile
└── docker-compose.yml
```

دو فایل اصلی آواتار بدون تغییر در این مسیرها قرار گرفته‌اند:

- `frontend/src/avatar/avatar.js`
- `frontend/src/avatar/body.js`

این دو فایل در وضعیت فعلی از Canvas 2D و `Path2D` استفاده می‌کنند. برای اینکه فایل‌های طراحی دست‌نخورده بمانند و در عین حال Three.js در معماری حضور داشته باشد، خروجی Canvas با `THREE.CanvasTexture` روی یک صفحهٔ سه‌بعدی قرار می‌گیرد.

## اجرای توسعه‌ای

پیش‌نیازها: Node.js 22 یا جدیدتر، PostgreSQL 15 یا جدیدتر و npm.

### 1. دیتابیس

از مسیر اصلی پروژه:

```bash
cp .env.example .env
```

مقادیر `POSTGRES_PASSWORD` و `JWT_SECRET` را در `.env` تغییر دهید. سپس:

```bash
docker compose up -d db
```

### 2. Backend

```bash
cd backend
cp .env.example .env
```

در `backend/.env` مقدار `DATABASE_URL` را مطابق PostgreSQL خود تنظیم کنید و یک `JWT_SECRET` تصادفی و حداقل ۳۲ کاراکتری قرار دهید.

```bash
npm install
npx prisma generate
npx prisma migrate deploy
npm run dev
```

Backend روی `http://localhost:4000` اجرا می‌شود.

### 3. Frontend

در ترمینال دیگری:

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

سپس `http://localhost:5173` را باز کنید. Vite درخواست‌های `/api` را به Backend ارسال می‌کند.

توکن Embed از قبل در `.env.example` فرانت‌اند مطابق کدی که ارائه کردید قرار گرفته است. در صورت تعویض توکن، همان مقدار را در `frontend/.env` به‌روزرسانی کنید.

## اجرای یک‌مرحله‌ای با Docker

از مسیر اصلی:

```bash
cp .env.example .env
```

مقادیر رمز دیتابیس و JWT را تغییر دهید و سپس:

```bash
docker compose up -d --build
```

برنامه روی `http://localhost:4000` در دسترس است. برای استقرار عمومی، آن را پشت HTTPS قرار دهید و `COOKIE_SECURE=true` تنظیم کنید. چون کوکی نشست `HttpOnly` است، بهتر است رابط و API از یک دامنه و از طریق reverse proxy ارائه شوند.

## رفتار حساب کاربری

- ثبت‌نام و ورود با یک شناسه انجام می‌شود: ایمیل یا شماره موبایل.
- ارسال OTP یا تأیید هویت در این نسخه وجود ندارد.
- رمز عبور با bcrypt هش می‌شود و به‌صورت متن ساده ذخیره نمی‌شود.
- نشست با کوکی `HttpOnly` هفت‌روزه نگهداری می‌شود.
- ایمیل و موبایل در دیتابیس یکتا هستند.

## فیلدهای دیتابیس

مدل `User` فیلدهای درخواستی را با همان نام‌ها نگه می‌دارد:

| فیلد | کاربرد |
|---|---|
| `name` | نام کاربر |
| `phone` | شماره موبایل، در صورت ثبت با موبایل |
| `email` | ایمیل، در صورت ثبت با ایمیل |
| `pass` | هش رمز عبور |
| `promt_assitant` | دستورالعمل اختصاصی دستیار |
| `history_assitant` | آرایهٔ JSON سوابق مکالمه |

## اتصال Dograh

- اسکریپت Embed بعد از ورود کاربر بارگذاری می‌شود.
- `setContext()` بلافاصله پیش از `start()` اجرا می‌شود و اطلاعات کاربر و `promt_assitant` را به context تماس می‌فرستد.
- `start()` مستقیماً در handler کلیک اجرا می‌شود تا محدودیت مجوز میکروفن مرورگر رعایت شود.
- وضعیت‌های `idle`، `connecting`، `connected` و `failed` به رابط و آواتار منتقل می‌شوند.
- برای میکروفن، سایت باید روی HTTPS باشد؛ localhost برای توسعه استثناست.

### محدودیت همگام‌سازی لب و تاریخچه

در مستندات Embed که در اختیار پروژه قرار گرفت، رویدادهای `onCallStart`، `onCallEnd`، `onStatusChange` و `onError` وجود دارند؛ اما رویداد تشخیص گفتار دستیار، سطح صدای خروجی یا متن transcript معرفی نشده است. بنابراین این نسخه وضعیت تماس، نور و حرکت نمایشی دهان هنگام فعال بودن تماس را هماهنگ می‌کند؛ حرکت دهان به‌صورت انیمیشن وضعیت است و lip-sync واقعی یا ثبت خودکار transcript محسوب نمی‌شود.

برای ذخیرهٔ transcript، مسیر `POST /api/assistant/history` آماده است. پس از آنکه Dograh خروجی transcript یا رویداد گفتار را در اختیار برنامه بگذارد، می‌توان آن را به این API متصل کرد. صرفاً از `connected` نمی‌توان فهمید در همان لحظه دستیار صحبت می‌کند یا کاربر.

## API اصلی

| متد | مسیر | توضیح |
|---|---|---|
| `POST` | `/api/auth/register` | ثبت‌نام با `name`, `identifier`, `pass` |
| `POST` | `/api/auth/login` | ورود با `identifier`, `pass` |
| `POST` | `/api/auth/logout` | خروج |
| `GET` | `/api/auth/me` | اطلاعات کاربر جاری |
| `GET` | `/api/assistant/prompt` | دریافت prompt |
| `PUT` | `/api/assistant/prompt` | ذخیرهٔ prompt |
| `GET` | `/api/assistant/history` | دریافت history |
| `POST` | `/api/assistant/history` | افزودن یک رکورد transcript |
| `GET` | `/api/health` | سلامت سرویس |

## نکات امنیتی و استقرار

- توکن Embed سمت مرورگر استفاده می‌شود و طبیعتاً محرمانه نیست؛ محدودیت و دامنهٔ مجاز آن را در تنظیمات Dograh مدیریت کنید.
- در محیط عملیاتی `JWT_SECRET` و رمز PostgreSQL را قوی و اختصاصی انتخاب کنید.
- برای این نسخه، ثبت‌نام بدون OTP مطابق درخواست پیاده شده است؛ در محصول عمومی، این تصمیم ریسک جعل شماره/ایمیل و بازیابی حساب را دارد.
- اگر Frontend و Backend روی دامنه‌های جدا اجرا شوند، تنظیم CORS و cookie باید متناسب با همان دامنه‌ها و HTTPS تغییر کند. پیکربندی پیش‌فرض بر مبنای یک origin است.
