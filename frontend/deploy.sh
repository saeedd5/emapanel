#!/bin/bash

# خروج از اسکریپت در صورت بروز هرگونه خطا
set -e

echo "📦 شروع فرآیند دپلوی فرانت‌اند روی دامنه panel.emait.ir..."

# ۱. نصب پکیج‌ها (در صورت نیاز)
# echo "Step 1: Installing dependencies..."
# npm install

# ۲. بیلد پروداکشن پروژه (تولید فایل‌های نهایی در پوشه dist)
echo "Step 2: Building the project..."
npm run build

# ۳. تمیز کردن مسیر سرور و انتقال فایل‌های جدید به روت Nginx
echo "Step 3: Deploying files to /var/www/panel.emait.ir/html ..."
sudo rm -rf /var/www/panel.emait.ir/html/*
sudo cp -r dist/* /var/www/panel.emait.ir/html/

# ۴. تنظیم دسترسی‌های وب‌سرور
echo "Step 4: Setting permissions..."
sudo chown -R www-data:www-data /var/www/panel.emait.ir/html
sudo chmod -R 755 /var/www/panel.emait.ir/html

# ۵. تست سلامت کانفیگ Nginx و ریلود آن
echo "Step 5: Reloading Nginx..."
sudo nginx -t
sudo systemctl reload nginx

echo "🚀 دپلوی با موفقیت انجام شد! پروژه روی آدرس http://panel.emait.ir در دسترس است."


