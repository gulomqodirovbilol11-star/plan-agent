import { Bot, Context } from "grammy";
import { env } from "../config/env";
import {
  extractTasksFromAudio,
  extractTasksFromText,
} from "../services/gemini.service";
import {
  completeTask,
  listUserTasks,
  saveExtractedTasks,
  upsertUser,
} from "../services/tasks.service";

export const bot = new Bot(env.TELEGRAM_BOT_TOKEN);

/**
 * Context ichidan telegram_id ni BigInt sifatida olish
 */
function getTelegramId(ctx: Context): bigint | null {
  return ctx.from?.id ? BigInt(ctx.from.id) : null;
}

/**
 * /start komandasi
 */
bot.command("start", async (ctx) => {
  const telegramId = getTelegramId(ctx);
  if (telegramId) {
    await upsertUser(telegramId, {
      username: ctx.from?.username,
      firstName: ctx.from?.first_name,
    });
  }

  const welcomeMessage =
    `👋 <b>Assalomu alaykum, ${ctx.from?.first_name ?? "foydalanuvchi"}!</b>\n\n` +
    `Men sizning <b>Sun'iy Intellekt (Gemini)</b> asosidagi shaxsiy rejalashtiruvchi yordamchingizman.\n\n` +
    `🎙 <b>Qanday ishlatiladi?</b>\n` +
    `• Menga shunchaki <b>ovozli xabar (voice message)</b> yuboring. Masalan:\n` +
    `  <i>"Ertaga soat 15:00 da loyiha hisobotini topshirishim kerak, keyin do'stim bilan uchrashishim zarur"</i>\n` +
    `• Gemini audioni tinglaydi, vazifalarni va muddatlarni ajratib oladi hamda rejangizga qo'shadi!\n` +
    `• Muddati kelganda (15 daqiqa oldin) sizga eslatma yuboraman ⏰\n\n` +
    `📌 <b>Mavjud buyruqlar:</b>\n` +
    `• /tasks — Ochiq vazifalar ro'yxatini ko'rish\n` +
    `• /done &lt;ID&gt; — Vazifani bajarildi deb belgilash\n` +
    `• /help — Yordam ma'lumotlari`;

  await ctx.reply(welcomeMessage, { parse_mode: "HTML" });
});

/**
 * /help komandasi
 */
bot.command("help", async (ctx) => {
  const helpText =
    `📖 <b>Yordam bo'limi:</b>\n\n` +
    `1. <b>Ovozli xabar yuborish:</b> Shunchaki audio yuboring. AI o'zi tahlil qiladi.\n` +
    `2. <b>Matn yuborish:</b> Oddiy matnli xabarda rejalaringizni yozsangiz ham AI ularni ajratib oladi.\n` +
    `3. <b>/tasks:</b> Hozirgi barcha bajarilmagan vazifalarni ko'rsatadi.\n` +
    `4. <b>/done [id]:</b> Vazifani yakunlangan deb belgilaydi (masalan: <code>/done clx123abc</code>).\n` +
    `5. <b>Eslatmalar:</b> Vazifa belgilangan vaqtidan 15 daqiqa oldin sizga xabar beriladi.`;

  await ctx.reply(helpText, { parse_mode: "HTML" });
});

/**
 * /tasks komandasi - ochiq vazifalar ro'yxati
 */
bot.command("tasks", async (ctx) => {
  const telegramId = getTelegramId(ctx);
  if (!telegramId) return;

  const tasks = await listUserTasks(telegramId, true);
  if (tasks.length === 0) {
    await ctx.reply("🎉 Sizda hozircha hech qanday ochiq vazifa yo'q!");
    return;
  }

  const taskListText = tasks
    .map((task, index) => {
      const formattedDate = task.due_date
        ? `📅 ${task.due_date.toLocaleString("uz-UZ", {
            timeZone: "Asia/Tashkent",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
          })}`
        : "📅 Muddat: Belgilanmagan";

      const desc = task.description ? `\n   📝 ${task.description}` : "";
      return `${index + 1}. <b>${task.title}</b>${desc}\n   ${formattedDate}\n   🆔 <code>${task.id}</code>`;
    })
    .join("\n\n");

  await ctx.reply(
    `📋 <b>Sizning ochiq vazifalaringiz (${tasks.length} ta):</b>\n\n${taskListText}\n\n<i>Vazifani yakunlash uchun:</i> <code>/done ID</code>`,
    { parse_mode: "HTML" },
  );
});

/**
 * /done komandasi - vazifani yakunlash
 */
bot.command("done", async (ctx) => {
  const telegramId = getTelegramId(ctx);
  const taskId = ctx.match.trim();

  if (!telegramId || !taskId) {
    await ctx.reply("Iltimos, vazifa ID sini kiriting. Masalan: <code>/done clxyz123</code>", {
      parse_mode: "HTML",
    });
    return;
  }

  const success = await completeTask(telegramId, taskId);
  if (success) {
    await ctx.reply("✅ Vazifa muvaffaqiyatli bajarildi deb belgilandi! Barakalla! 🎉");
  } else {
    await ctx.reply("❌ Bunday ID ga ega ochiq vazifa topilmadi.");
  }
});

/**
 * Ovozli xabar (voice) handleri
 */
bot.on("message:voice", async (ctx) => {
  const telegramId = getTelegramId(ctx);
  if (!telegramId) return;

  // Foydalanuvchini bazada yangilaymiz
  await upsertUser(telegramId, {
    username: ctx.from?.username,
    firstName: ctx.from?.first_name,
  });

  const statusMsg = await ctx.reply(
    "🎙 <i>Ovozli xabar qabul qilindi. Gemini AI audioni tahlil qilib rejalarni ajratmoqda...</i>",
    { parse_mode: "HTML" },
  );

  try {
    const voice = ctx.message.voice;
    const file = await ctx.api.getFile(voice.file_id);

    if (!file.file_path) {
      throw new Error("Telegram fayl yo'lini qaytarmadi.");
    }

    // Audio faylni to'g'ridan-to'g'ri Telegram API dan Buffer ga yuklab olamiz
    const fileUrl = `https://api.telegram.org/file/bot${env.TELEGRAM_BOT_TOKEN}/${file.file_path}`;
    const downloadResponse = await fetch(fileUrl);
    if (!downloadResponse.ok) {
      throw new Error(`Ovozli faylni yuklab olishda xatolik: ${downloadResponse.status}`);
    }

    const audioBuffer = Buffer.from(await downloadResponse.arrayBuffer());

    // Gemini API ga audio buffer yuboriladi va rejalashtirilgan vazifalar JSON olinadi
    const aiResult = await extractTasksFromAudio(
      audioBuffer,
      voice.mime_type ?? "audio/ogg",
    );

    if (!aiResult.tasks || aiResult.tasks.length === 0) {
      await ctx.api.editMessageText(
        ctx.chat.id,
        statusMsg.message_id,
        "🤔 Ovozli xabarda hech qanday aniq vazifa yoki reja aniqlanmadi. Iltimos, nima qilmoqchi ekanligingizni batafsilroq ayting.",
      );
      return;
    }

    // Vazifalarni ma'lumotlar bazasiga saqlaymiz
    const savedTasks = await saveExtractedTasks(telegramId, aiResult.tasks);

    // Foydalanuvchiga natijani chiroyli ko'rsatamiz
    const responseLines = savedTasks.map((t, idx) => {
      const formattedDate = t.due_date
        ? `📅 Muddat: ${t.due_date.toLocaleString("uz-UZ", {
            timeZone: "Asia/Tashkent",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
          })}`
        : "📅 Muddat: Belgilanmagan";

      const desc = t.description ? `\n   📝 ${t.description}` : "";
      return `${idx + 1}️⃣ <b>${t.title}</b>${desc}\n   ${formattedDate}\n   🆔 <code>${t.id}</code>`;
    });

    const replyMessage =
      `🎯 <b>Gemini AI ${savedTasks.length} ta yangi vazifa ajratib oldi va saqladi:</b>\n\n` +
      responseLines.join("\n\n") +
      `\n\n<i>Vazifani yakunlash uchun:</i> <code>/done &lt;ID&gt;</code>`;

    await ctx.api.editMessageText(ctx.chat.id, statusMsg.message_id, replyMessage, {
      parse_mode: "HTML",
    });
  } catch (error) {
    console.error("Ovozli xabarni qayta ishlashda xatolik:", error);
    await ctx.api.editMessageText(
      ctx.chat.id,
      statusMsg.message_id,
      "❌ Kechirasiz, ovozli xabarni tahlil qilishda texnik xatolik yuz berdi. Iltimos, qaytadan urinib ko'ring.",
    );
  }
});

/**
 * Matnli xabar handleri (Agar foydalanuvchi oddiy xabarda reja yozsa)
 */
bot.on("message:text", async (ctx) => {
  // Buyruqlarni e'tiborsiz qoldiramiz (ular command handlerlarida ushlanadi)
  if (ctx.message.text.startsWith("/")) return;

  const telegramId = getTelegramId(ctx);
  if (!telegramId) return;

  await upsertUser(telegramId, {
    username: ctx.from?.username,
    firstName: ctx.from?.first_name,
  });

  const text = ctx.message.text.trim();
  if (text.length < 3) return;

  const statusMsg = await ctx.reply("🧠 <i>Matn tahlil qilinmoqda...</i>", {
    parse_mode: "HTML",
  });

  try {
    const aiResult = await extractTasksFromText(text);

    if (!aiResult.tasks || aiResult.tasks.length === 0) {
      await ctx.api.deleteMessage(ctx.chat.id, statusMsg.message_id);
      return;
    }

    const savedTasks = await saveExtractedTasks(telegramId, aiResult.tasks);

    const responseLines = savedTasks.map((t, idx) => {
      const formattedDate = t.due_date
        ? `📅 Muddat: ${t.due_date.toLocaleString("uz-UZ", {
            timeZone: "Asia/Tashkent",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
          })}`
        : "📅 Muddat: Belgilanmagan";

      const desc = t.description ? `\n   📝 ${t.description}` : "";
      return `${idx + 1}️⃣ <b>${t.title}</b>${desc}\n   ${formattedDate}\n   🆔 <code>${t.id}</code>`;
    });

    const replyMessage =
      `🎯 <b>Matndan ${savedTasks.length} ta yangi vazifa ajratildi:</b>\n\n` +
      responseLines.join("\n\n") +
      `\n\n<i>Vazifani yakunlash uchun:</i> <code>/done &lt;ID&gt;</code>`;

    await ctx.api.editMessageText(ctx.chat.id, statusMsg.message_id, replyMessage, {
      parse_mode: "HTML",
    });
  } catch (error) {
    console.error("Matnni tahlil qilishda xatolik:", error);
    await ctx.api.editMessageText(
      ctx.chat.id,
      statusMsg.message_id,
      "❌ Matnni tahlil qilishda xatolik yuz berdi.",
    );
  }
});

/**
 * Global xatoliklar ushlovchisi
 */
bot.catch((err) => {
  console.error("Telegram botda kutilmagan xatolik yuz berdi:", err);
});
