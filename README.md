# عيادة نور — نظام حجز عيادة مخصص + مساعد AI
# Noor Clinic — Custom Clinic Booking System + AI Assistant

نظام حقيقي كامل لعيادة واحدة (مش multi-tenant): موقع عربي بهوية العيادة،
حجز أونلاين بمنع الحجز المزدوج، لوحة إدارة، ومساعد ذكي بيرد من بيانات
العيادة نفسها وبيحجز، على الموقع وعلى واتساب.

A real, complete system for one clinic (not multi-tenant): Arabic branded
website, online booking with double-booking prevention, admin dashboard,
and an AI assistant grounded in the clinic's own data that answers and
books — on the website and on WhatsApp.

## التشغيل / Run locally

```bash
npm install        # or: bun install
cp .env.example .env
npm run db:seed    # creates prisma/dev.db with clinic data + admin
npm run dev        # http://localhost:3000
```

- الموقع: `/` — الحجز: `/book` — الإدارة: `/admin`
- حساب الإدارة التجريبي: `admin@noor.clinic` / `admin123` — **غيّره قبل أي استخدام حقيقي**
- قاعدة البيانات SQLite مدمجة في Node (من غير تنزيلات native). مخطط
  Prisma في `prisma/schema.prisma` جاهز للنقل إلى Postgres.

## المساعد الذكي / AI assistant

بيرد فقط من قاعدة بيانات العيادة (خدمات، أسعار، أطباء، مواعيد) وقاعدة
المعرفة اللي الإدارة بتعدلها من الداشبورد. لا يخترع أسعارًا ولا يقدم
نصيحة طبية، وبيحوّل للحجز أو الاتصال عند الحاجة. إنشاء الحجز نفسه كود
حتمي (مش متروك للنموذج).

- **من غير أي مفتاح:** محرك محادثة مصري كامل بذاكرة جلسة (جدول
  `ChatSession`): حجز خطوة بخطوة (خدمة ← يوم ← ساعة من المواعيد المتاحة
  فعليًا ← اسم ← موبايل ← تأكيد)، أسعار ومواعيد وعنوان ودفع وتقسيط
  وأطباء، إلغاء/تغيير حجز من الشات، فهم مرادفات اللهجة والفرانكو
  (تنضيف، عصب، bekam el tabyeed)، وردود سريعة سياقية في الواجهة.
  ده الوضع اللي شغال على الموقع المنشور حاليًا.
- **بمفتاح API:** الأسئلة خارج السكريبت بتروح لنموذج LLM (OpenAI-compatible)
  مع نفس بيانات العيادة وتاريخ المحادثة، وبرومبت بيفرض العامية المصرية
  والاختصار وعدم اختراع أسعار (أي رد فيه سعر مش حقيقي بيترفض ويرجع
  للرد الحتمي). الأسعار والحجز نفسه دايمًا كود حتمي، مش متروك للنموذج.
  سلسلة مزودين (أي مفتاح موجود بيشتغل، وبيتنقل للي بعده عند
  429/503/404/مهلة، بحد أقصى 7 محاولات في ~20 ثانية): Gemini
  (`gemini-3.8-flash` ثم `gemini-3.7-flash` ثم `gemini-3.8-flash-lite`،
  وقابل للتغيير بـ`AI_MODEL`) ← Groq ← OpenRouter ← SambaNova ←
  Cerebras ← Mistral ← OpenAI. حط المفاتيح في `.env` محليًا أو في
  **Vercel ← Project ← Settings ← Environment Variables** وبعدين Redeploy.
  مجاني من غير كارت (اتحقق ديسمبر 2026):
  - `GEMINI_API_KEY` من https://aistudio.google.com/apikey
  - `GROQ_API_KEY` من https://console.groq.com/keys (100 طلب/يوم/موديل)
  - `OPENROUTER_API_KEY` من https://openrouter.ai/keys (موديلات `:free`، 50 طلب/يوم)
  - `SAMBANOVA_API_KEY` من https://cloud.sambanova.ai (20 طلب/يوم/موديل، من غير ربط كارت)
  - Cerebras بقى بيطلب وسيلة دفع للتجربة وMistral لغى الـAPI المجاني،
    فدول اختياريين لو عندك مفتاح.
  - مفيش endpoint من غير مفتاح: Pollinations اتجرّب ورجع 402 (حد يومي
    مشترك على الـIP خلصان) وحدوده 1 طلب/45 ثانية من غير ضمان، فمش
    مناسب لشات مرضى.

## واتساب / WhatsApp Cloud API

الـwebhook جاهز على `/api/whatsapp` (تحقق hub.challenge + توقيع
X-Hub-Signature-256 + إرسال الرد). خطوات الربط الكاملة والتكاليف في
`RESEARCH.md`. باختصار: تطبيق Meta ← WhatsApp ← رقم تجريبي مجاني ←
حط `WHATSAPP_VERIFY_TOKEN` و`WHATSAPP_ACCESS_TOKEN` و
`WHATSAPP_PHONE_NUMBER_ID` و`WHATSAPP_APP_SECRET` في `.env` واشترك في
حدث `messages`. الردود الحرة داخل نافذة 24 ساعة؛ خارجها قوالب معتمدة.

## تخصيصه لعيادة تانية / Re-customize for another clinic

1. `src/lib/clinic.ts` — الاسم، العنوان، التليفون، رقم واتساب.
2. `prisma/seed.mjs` — الخدمات والأسعار والأطباء والمواعيد وقاعدة المعرفة.
3. ألوان البراند في `src/app/globals.css` (`--color-brand`, `--color-sand`).
4. `npm run db:seed` من جديد.

## النشر / Deployment

- **Vercel + Neon/Supabase (Postgres):** غيّر provider في
  `prisma/schema.prisma` إلى `postgresql`، حط `DATABASE_URL`، شغّل
  `prisma db push` ثم الـseed، واستبدل `src/lib/db.ts` بـ
  `new PrismaClient()` (نفس الواجهة، من غير تغيير باقي الكود).
- أو أي VPS: `npm run build && npm start` مع SQLite كما هو.
- متغيرات الإنتاج: `AUTH_SECRET` قوي، مفتاح AI، ومتغيرات واتساب.

## المعمارية / Architecture

```mermaid
flowchart LR
  P[Patient] -->|website / chat| N[Next.js app]
  P -->|WhatsApp| W[WhatsApp Cloud API] -->|webhook| N
  N --> DB[(SQLite / Postgres)]
  N --> AI[AI provider<br/>Gemini/Groq/OpenRouter]
  A[Clinic admin] -->|dashboard| N
```

## نقط السي في / CV bullets

- Built a production-style Arabic clinic booking system (Next.js,
  TypeScript, SQLite/Postgres) with slot generation, database-level
  double-booking prevention, and an admin dashboard for bookings,
  services, doctors, hours, and the AI knowledge base.
- Implemented a grounded AI assistant (provider-agnostic:
  Gemini/Groq/OpenRouter/OpenAI) that answers only from clinic data,
  creates real bookings from chat, refuses medical advice, and falls
  back to a deterministic data-driven engine with no API key.
- Integrated WhatsApp Cloud API webhook with signature verification so
  the same assistant answers and books on the clinic's WhatsApp number.

- بنيت نظام حجز عيادات عربي (Next.js وTypeScript) بمنع حجز مزدوج على
  مستوى قاعدة البيانات ولوحة إدارة كاملة.
- نفذت مساعد AI مؤسسًا على بيانات العيادة بيحجز فعليًا من المحادثة
  وبيشتغل على الموقع وواتساب.

## الصور ولوحة التحكم
- صور الموقع في `public/images/` من Unsplash/Pexels (رخص تسمح بالاستخدام التجاري)، موصوفة في الصفحة كصور توضيحية لأجواء العيادة، والأطباء بحروف أولى لا صور ستوك.
- لوحة التحكم `/admin`: حجوزات بفلترة المصدر (الموقع/الشات بوت/واتساب/يدوي) والحالة والتاريخ، بحث بالاسم/الموبايل، حجوزات النهارده، تفاصيل كل حجز، تأكيد/إلغاء/تمت الزيارة، وإضافة حجز يدوي من اللوحة بمواعيد متاحة فعليًا ومنع الحجز المزدوج.
