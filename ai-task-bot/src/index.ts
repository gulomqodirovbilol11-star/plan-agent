import { bot } from "./bot/bot";
import { prisma } from "./database/client";
import { startScheduler, stopScheduler } from "./jobs/scheduler";

async function main(): Promise<void> {
  console.log("🚀 Server ishga tushmoqda...");

  // Ma'lumotlar bazasiga ulanish
  await prisma.$connect();
  console.log("🗄 Ma'lumotlar bazasiga muvaffaqiyatli ulandi (PostgreSQL).");

  // Notification Worker (Scheduler) ni ishga tushirish
  startScheduler(bot);

  // Telegram botni polling rejimida ishga tushirish
  console.log("🤖 Telegram AI bot ishga tushmoqda...");
  await bot.start({
    onStart: (botInfo) => {
      console.log(`✅ Bot muvaffaqiyatli ishga tushdi: @${botInfo.username}`);
    },
  });
}

// Boshlang'ich xatoliklar boshqaruvi
void main().catch(async (error: unknown) => {
  console.error("❌ Ilovani ishga tushirishda jiddiy xatolik yuz berdi:", error);
  await prisma.$disconnect();
  process.exitCode = 1;
});

// Graceful shutdown (xavfsiz to'xtatish)
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, async () => {
    console.log(`\n🛑 Qabul qilingan signal: ${signal}. Tizim xavfsiz to'xtatilmoqda...`);
    stopScheduler();
    await bot.stop();
    await prisma.$disconnect();
    console.log("👋 Barcha xizmatlar to'xtatildi. Xayr!");
    process.exit(0);
  });
}
