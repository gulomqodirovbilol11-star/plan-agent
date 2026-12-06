import dotenv from "dotenv";
dotenv.config({ override: true });
import { z } from "zod";

const envSchema = z.object({
  TELEGRAM_BOT_TOKEN: z.string().min(1, "TELEGRAM_BOT_TOKEN kiritilishi shart"),
  GEMINI_API_KEY: z.string().min(1, "GEMINI_API_KEY kiritilishi shart"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL kiritilishi shart"),
  GEMINI_MODEL: z.string().default("gemini-3.8-flash"),
  REMINDER_CRON: z.string().default("* * * * *"),
  REMINDER_ADVANCE_MINUTES: z.coerce.number().default(15),
});

export const env = envSchema.parse(process.env);
