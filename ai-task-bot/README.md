# 🤖 AI Task & Voice Planning Telegram Bot

Professional darajadagi Telegram bot va AI rejalashtiruvchi agent backend arxitekturasi. Ushbu bot ovozli (voice) va matnli xabarlarni **Google Gemini API** (`gemini-3.8-flash`) orqali real vaqtda tahlil qilib, strukturalangan rejalarga aylantiradi, **PostgreSQL (Prisma ORM)** ga saqlaydi va **node-cron** orqali eslatmalar yuboradi.

---

## 🛠 Texnologiyalar steki

- **Runtime:** Node.js (v20+) & TypeScript
- **Telegram Framework:** [Grammy](https://grammy.dev/)
- **AI / Multimodal LLM:** [@google/genai](https://www.npmjs.com/package/@google/genai) (`gemini-3.8-flash` / `gemini-1.5-pro`)
- **Database & ORM:** PostgreSQL & [Prisma ORM](https://www.prisma.io/)
- **Cron & Scheduler:** [node-cron](https://www.npmjs.com/package/node-cron)
- **Validation & Env:** [Zod](https://zod.dev/) & dotenv

---

## 🏗 Loyiha Arxitekturasi

```text
ai-task-bot/
├── prisma/
│   └── schema.prisma         # PostgreSQL User va Task modellari
├── src/
│   ├── config/
│   │   └── env.ts            # Muhit o'zgaruvchilarini (env) Zod orqali validatsiya qilish
│   ├── database/
│   │   └── client.ts         # PrismaClient singleton ulanishi
│   ├── types/
│   │   └── index.ts          # TypeScript interfeyslari (DTO va AI javoblari)
│   ├── services/
│   │   ├── gemini.service.ts # Gemini STT va JSON formatda rejalarni ajratish servisi
│   │   └── tasks.service.ts  # Prisma bilan foydalanuvchi va vazifalar CRUD amallari
│   ├── jobs/
│   │   └── scheduler.ts      # node-cron eslatma tizimi (Notification Worker)
│   ├── bot/
│   │   └── bot.ts            # Telegram bot komandalari va Voice handleri
│   └── index.ts              # Asosiy ishga tushirish nuqtasi (Graceful shutdown)
├── .env.example
├── package.json
└── tsconfig.json
```

---

## 🚀 O'rnatish va Ishga Tushirish

### 1. Bog'liqliklarni o'rnatish
```bash
npm install
```

### 2. Muhit o'zgaruvchilarini sozlash
`.env.example` faylidan nusxa olib `.env` yarating:
```bash
cp .env.example .env
```
Quyidagi qiymatlarni kiriting:
```env
TELEGRAM_BOT_TOKEN="your_telegram_bot_token"
GEMINI_API_KEY="your_gemini_api_key"
DATABASE_URL="postgresql://postgres:password@localhost:5432/ai_task_bot?schema=public"
GEMINI_MODEL="gemini-3.8-flash"
REMINDER_CRON="* * * * *"
REMINDER_ADVANCE_MINUTES=15
```

### 3. Ma'lumotlar bazasi migratsiyasi
```bash
# Prisma client generatsiya qilish
npm run db:generate

# Migratsiyani qo'llash
npm run db:migrate
```

### 4. Botni ishga tushirish
```bash
# Development rejimida (hot reload):
npm run dev

# Production build va start:
npm run build
npm run start
```

---

## 📌 Telegram Bot Buyruqlari va Imkoniyatlari

- `🎙 Ovozli xabar yuborish`: Gemini audioni tinglab, barcha rejalarni, ularning tavsifini va aniq muddatini ajratib oladi va bazaga kiritadi.
- `💬 Matn yuborish`: Matnli xabardagi rejalarni ham avtomatik tahlil qiladi.
- `/tasks`: Barcha bajarilmagan ochiq vazifalar ro'yxatini ko'rish.
- `/done <ID>`: Vazifani bajarildi deb belgilash.
- `/start` va `/help`: Foydalanish bo'yicha qo'llanma.
