import cron, { ScheduledTask } from "node-cron";
import { Bot } from "grammy";
import { env } from "../config/env";
import {
  findPendingReminderTasks,
  markTaskAsNotified,
} from "../services/tasks.service";

let isRunning = false;
let currentTask: ScheduledTask | null = null;

/**
 * Muddati yaqinlashgan vazifalarni tekshirib, foydalanuvchiga eslatma yuboruvchi asosiy funksiya
 */
export async function checkAndSendReminders(bot: Bot): Promise<void> {
  // Parallel ishga tushishlarning (overlapping) oldini olamiz
  if (isRunning) {
    console.log("⏳ Avvalgi eslatma tekshiruvi hali yakunlanmadi, bu navbat o'tkazib yuborildi.");
    return;
  }

  isRunning = true;

  try {
    const dueTasks = await findPendingReminderTasks(env.REMINDER_ADVANCE_MINUTES);

    if (dueTasks.length === 0) {
      return;
    }

    console.log(`🔔 Eslatma yuborilishi kerak bo'lgan ${dueTasks.length} ta vazifa topildi.`);

    for (const task of dueTasks) {
      try {
        const formattedDate = task.due_date
          ? task.due_date.toLocaleString("uz-UZ", {
              timeZone: "Asia/Tashkent",
              year: "numeric",
              month: "2-digit",
              day: "2-digit",
              hour: "2-digit",
              minute: "2-digit",
            })
          : "Belgilanmagan";

        const message =
          `⏰ <b>ESLATMA: Vazifa vaqti yaqinlashdi!</b>\n\n` +
          `📌 <b>Nomi:</b> ${task.title}\n` +
          (task.description ? `📝 <b>Tavsif:</b> ${task.description}\n` : "") +
          `📅 <b>Muddat:</b> ${formattedDate}\n` +
          `🆔 <code>${task.id}</code>\n\n` +
          `<i>Bajarilgan bo'lsa:</i> <code>/done ${task.id}</code>`;

        await bot.api.sendMessage(Number(task.user.telegram_id), message, {
          parse_mode: "HTML",
        });

        // Eslatma muvaffaqiyatli yuborildi - notified statusini true ga o'zgartiramiz
        await markTaskAsNotified(task.id);
        console.log(`✅ Eslatma yuborildi: [${task.id}] -> Telegram ID: ${task.user.telegram_id}`);
      } catch (sendError) {
        console.error(
          `❌ Foydalanuvchiga [${task.user.telegram_id}] eslatma yuborishda xatolik:`,
          sendError,
        );
        // Agar foydalanuvchi botni bloklagan bo'lsa yoki xatolik bo'lsa, qayta-qayta urinib botni to'xtatib qo'ymaslik uchun notified true qilinadi
        await markTaskAsNotified(task.id);
      }
    }
  } catch (error) {
    console.error("❌ Eslatma tekshiruvida kutilmagan xatolik yuz berdi:", error);
  } finally {
    isRunning = false;
  }
}

/**
 * node-cron orqali eslatma tekshiruvini (Notification Worker) ishga tushirish
 */
export function startScheduler(bot: Bot): ScheduledTask {
  console.log(`⏰ Eslatma xizmati yoqildi (Cron jadvali: '${env.REMINDER_CRON}', muddatdan ${env.REMINDER_ADVANCE_MINUTES} daqiqa oldin eslatadi).`);

  currentTask = cron.schedule(env.REMINDER_CRON, () => {
    void checkAndSendReminders(bot);
  });

  return currentTask;
}

/**
 * Eslatma tizimini to'xtatish
 */
export function stopScheduler(): void {
  if (currentTask) {
    currentTask.stop();
    console.log("🛑 Eslatma cron tizimi to'xtatildi.");
  }
}
