import { prisma } from "../database/client";
import { TaskItemDTO } from "../types";

/**
 * Foydalanuvchini bazada yangilaydi yoki yaratadi
 */
export async function upsertUser(
  telegramId: bigint,
  profile?: { username?: string; firstName?: string },
) {
  return prisma.user.upsert({
    where: { telegram_id: telegramId },
    create: {
      telegram_id: telegramId,
      username: profile?.username,
      first_name: profile?.firstName,
    },
    update: {
      username: profile?.username,
      first_name: profile?.firstName,
    },
  });
}

/**
 * AI tomonidan ajratib olingan vazifalarni bazaga saqlaydi
 */
export async function saveExtractedTasks(
  telegramId: bigint,
  tasks: TaskItemDTO[],
) {
  const user = await upsertUser(telegramId);

  const createdTasks = [];
  for (const task of tasks) {
    let parsedDueDate: Date | null = null;
    if (task.due_date) {
      const d = new Date(task.due_date);
      if (!Number.isNaN(d.getTime())) {
        parsedDueDate = d;
      }
    }

    const saved = await prisma.task.create({
      data: {
        user_id: user.id,
        title: task.title,
        description: task.description || null,
        due_date: parsedDueDate,
        is_completed: false,
        notified: false,
      },
    });
    createdTasks.push(saved);
  }

  return createdTasks;
}

/**
 * Foydalanuvchining ochiq vazifalarini ro'yxatini oladi
 */
export async function listUserTasks(telegramId: bigint, onlyOpen = true) {
  return prisma.task.findMany({
    where: {
      user: { telegram_id: telegramId },
      ...(onlyOpen ? { is_completed: false } : {}),
    },
    orderBy: [{ due_date: "asc" }, { created_at: "desc" }],
  });
}

/**
 * Vazifani bajarildi deb belgilaydi
 */
export async function completeTask(telegramId: bigint, taskId: string) {
  const result = await prisma.task.updateMany({
    where: {
      id: taskId,
      user: { telegram_id: telegramId },
      is_completed: false,
    },
    data: {
      is_completed: true,
    },
  });

  return result.count > 0;
}

/**
 * Eslatma yuborilishi kerak bo'lgan vazifalarni qidiradi:
 * due_date yaqinlashgan (masalan 15 minut qolganda yoki vaqti kelganda),
 * is_completed = false va notified = false
 */
export async function findPendingReminderTasks(advanceMinutes = 15) {
  const thresholdDate = new Date(Date.now() + advanceMinutes * 60 * 1000);

  return prisma.task.findMany({
    where: {
      is_completed: false,
      notified: false,
      due_date: {
        not: null,
        lte: thresholdDate,
      },
    },
    include: {
      user: {
        select: {
          telegram_id: true,
          first_name: true,
        },
      },
    },
  });
}

/**
 * Vazifani eslatma yuborilgan deb belgilaydi (race-condition xavfsiz)
 */
export async function markTaskAsNotified(taskId: string) {
  return prisma.task.updateMany({
    where: {
      id: taskId,
      notified: false,
    },
    data: {
      notified: true,
    },
  });
}
