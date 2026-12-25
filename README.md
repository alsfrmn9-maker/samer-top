# سامر توب (Samer Top) — S 1.5.0

منصة ويب متكاملة لمعالجة وضغط وتحويل الفيديو عبر **FFmpeg** بسيرفر حقيقي (Node.js / Express) وواجهة عربية (RTL) متجاوبة.

## التشغيل بأمر واحد

### تشغيل مباشر (Node.js + FFmpeg)
```bash
chmod +x start.sh && ./start.sh
```
يفتح على: `http://localhost:3000`

### تشغيل عبر Docker
```bash
docker compose up -d --build
```

## متغيرات البيئة (`.env`)
- `PORT`: منفذ السيرفر (افتراضي `3000`)
- `ADMIN_TOKEN`: مفتاح حماية مسار نشر التحديثات `POST /api/admin/release`
- `MAX_FILE_SIZE_MB`: الحد الأقصى لحجم الفيديو بالميجابايت (افتراضي `500`)
- `MAX_CONCURRENT_JOBS`: عدد مهام FFmpeg المتزامنة (افتراضي `1`)
- `FILE_TTL_MINUTES`: مدة حفظ الملفات المؤقتة قبل الحذف التلقائي (افتراضي `60`)
- `FFMPEG_THREADS`: عدد خيوط المعالجة (`0` = تلقائي حسب المعالج)
- `ENABLE_HW_ACCEL`: محاولة التسريع العتادي مع سقوط تلقائي آمن إلى `libx264`

## نشر تحديث مباشر من السيرفر
عند الضغط على زر **«تحديث»** في الهيدر، يفحص المتصفح `GET /api/version` بدون كاش، وعند تغيّر `latestVersion` أو `buildHash` يمسح الكاش القديم ويعيد تحميل الصفحة تلقائياً.

```bash
curl -X POST http://localhost:3000/api/admin/release \
  -H "Content-Type: application/json" \
  -H "x-admin-token: YOUR_ADMIN_TOKEN" \
  -d '{"latestVersion":"S 1.5.1","buildHash":"s151-20261226-001","notes":"تحسين سرعة 120 فريم"}'
```

## التواصل والدعم
- واتساب: `+96407519350835` — https://wa.me/9647519350835
- تيك توك: https://www.tiktok.com/@3d.samer

جميع الحقوق محفوظة لـ سامر توب © 2026.
