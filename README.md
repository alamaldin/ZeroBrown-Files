# مدير ملفات تيليجرام (توجيه فقط)

الواجهة على GitHub Pages، والخادم على Cloudflare Workers (GitHub Pages لا يشغّل خادماً).

1. أنشئ البوت في @BotFather بالأمر /newbot واحفظ التوكن.
2. أنشئ مستودعاً **عاماً** على GitHub وارفع الملفات كلها (بما فيها مجلد .github).
3. في Cloudflare: أنشئ قاعدة D1 باسم tg-files، ونفّذ محتوى schema.sql في تبويب Console.
4. عدّل wrangler.toml (رابط Pages ومعرّف القاعدة) وعدّل API في docs/index.html.
5. أنشئ API Token في Cloudflare بقالب "Edit Cloudflare Workers"، وتأكد من إضافة صلاحية D1 Edit.
   أضفه في GitHub: Settings > Secrets and variables > Actions باسم CLOUDFLARE_API_TOKEN.
6. شغّل النشر (أي commit على main).
7. في إعدادات الـ Worker أضف سرّين (Secret): BOT_TOKEN و WEBHOOK_SECRET (نص عشوائي من حروف وأرقام).
8. في GitHub: Settings > Pages > Branch: main، المجلد /docs.
9. اربط الـ webhook بفتح هذا الرابط مرة واحدة (بعد استبدال القيم):
   https://api.telegram.org/botTOKEN/setWebhook?url=https://tg-files.SUBDOMAIN.workers.dev/webhook&secret_token=WEBHOOK_SECRET

## الاستخدام
- أرسل أو وجّه ملفاً للبوت فيُحفظ، ثم أرسل /start لفتح التطبيق.
- لإضافة قناة أو مجموعة كوجهة: أضف البوت إليها **بنفسك** (مشرفاً في القناة).
- لا تحذف الرسالة الأصلية من محادثة البوت، وإلا تعذّر توجيهها.

لا تكتب التوكن داخل أي ملف في المستودع.
