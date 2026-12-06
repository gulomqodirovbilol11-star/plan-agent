import { GoogleGenAI, Type } from "@google/genai";
import { z } from "zod";
import { env } from "../config/env";
import { AITasksResponse } from "../types";

const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });

const taskItemSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional().default(""),
  due_date: z.string().nullable().optional(),
});

const aiTasksResponseSchema = z.object({
  tasks: z.array(taskItemSchema).default([]),
});

/**
 * Gemini uchun vazifalarni aniqlash tizim ko'rsatmasi (prompt)
 */
function buildSystemPrompt(): string {
  const now = new Date();
  const uzbekistanOffsetMs = 5 * 60 * 60 * 1000;
  const localTime = new Date(now.getTime() + uzbekistanOffsetMs).toISOString().replace("Z", "+05:00");

  return `
Siz professional shaxsiy yordamchi va rejalashtirish AI agentisiz.
Vazifangiz: Foydalanuvchining audio yoki matnli xabarini eshitib/o'qib, undagi reja va vazifalarni (to-do items) aniqlash hamda strukturaviy JSON formatida qaytarish.

Joriy vaqt konteksti:
- Hozirgi UTC vaqti: "${now.toISOString()}"
- Foydalanuvchi mahalliy vaqti (Toshkent / UTC+5): "${localTime}"

Qat'iy ko'rsatmalar:
1. Audiodagi so'zlarni diqqat bilan tahlil qiling. Agar xabarda bir yoki bir nechta vazifa/reja bo'lsa, ularning har birini alohida task elementi sifatida ajrating.
2. Vaqt va muddatlar:
   - Agar xabarda nisbiy yoki aniq vaqt aytilgan bo'lsa (masalan: "ertaga soat 14:00 da", "bugun kechqurun 20:00 da", "15 minutdan keyin", "dushanba kuni"), uni joriy vaqtga asoslanib aniq ISO 8601 UTC formatidagi "YYYY-MM-DDTHH:mm:ssZ" ko'rinishida hisoblang va "due_date" ga yozing.
   - Agar hech qanday muddat aytilmagan bo'lsa, "due_date" qiymatiga null qo'ying.
3. Sarlavha va tavsif:
   - "title": Vazifaning aniq, tushunarli va qisqa sarlavhasi (masalan: "Loyiha hisobotini topshirish", "Doktor ko'rigiga borish").
   - "description": Vazifa tafsilotlari, nima qilish kerakligi haqida qo'shimcha ma'lumot. Agar qo'shimcha tafsilot bo'lmasa, qisqacha tavsif bering.
4. Javobni FAQAT quyidagi JSON formatida qaytaring:
{
  "tasks": [
    {
      "title": "Vazifa nomi",
      "description": "Batafsil tavsif",
      "due_date": "YYYY-MM-DDTHH:mm:ssZ"
    }
  ]
}
`.trim();
}

/**
 * Gemini JSON schema konfiguratsiyasi
 */
const taskResponseSchema = {
  type: Type.OBJECT,
  properties: {
    tasks: {
      type: Type.ARRAY,
      description: "Ajratib olingan vazifalar ro'yxati",
      items: {
        type: Type.OBJECT,
        properties: {
          title: {
            type: Type.STRING,
            description: "Vazifaning qisqa va aniq nomi",
          },
          description: {
            type: Type.STRING,
            description: "Vazifa haqidagi batafsil tavsif",
          },
          due_date: {
            type: Type.STRING,
            description: "Vazifa bajarilish muddati ISO 8601 UTC (YYYY-MM-DDTHH:mm:ssZ) yoki null",
            nullable: true,
          },
        },
        required: ["title"],
      },
    },
  },
  required: ["tasks"],
};

/**
 * Ovozli xabarni (audio buffer) Gemini API ga yuborib, vazifalarni ajratib oladi
 */
export async function extractTasksFromAudio(
  audioBuffer: Buffer,
  mimeType: string = "audio/ogg",
): Promise<AITasksResponse> {
  const prompt = buildSystemPrompt();

  const response = await ai.models.generateContent({
    model: env.GEMINI_MODEL,
    contents: [
      {
        inlineData: {
          data: audioBuffer.toString("base64"),
          mimeType,
        },
      },
      prompt,
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: taskResponseSchema,
    },
  });

  const responseText = response.text?.trim();
  if (!responseText) {
    throw new Error("Gemini API dan javob bo'sh qaytdi.");
  }

  try {
    const rawParsed = JSON.parse(responseText);
    const validated = aiTasksResponseSchema.parse(rawParsed);
    return validated;
  } catch (error) {
    console.error("Gemini JSON parse xatosi. Xom javob:", responseText, error);
    throw new Error("Gemini javobini tahlil qilishda xatolik yuz berdi.");
  }
}

/**
 * Matnli xabarni Gemini API ga yuborib, vazifalarni ajratib oladi
 */
export async function extractTasksFromText(text: string): Promise<AITasksResponse> {
  const prompt = `${buildSystemPrompt()}\n\nFoydalanuvchi xabari: "${text}"`;

  const response = await ai.models.generateContent({
    model: env.GEMINI_MODEL,
    contents: [prompt],
    config: {
      responseMimeType: "application/json",
      responseSchema: taskResponseSchema,
    },
  });

  const responseText = response.text?.trim();
  if (!responseText) {
    throw new Error("Gemini API dan javob bo'sh qaytdi.");
  }

  try {
    const rawParsed = JSON.parse(responseText);
    const validated = aiTasksResponseSchema.parse(rawParsed);
    return validated;
  } catch (error) {
    console.error("Gemini JSON parse xatosi. Xom javob:", responseText, error);
    throw new Error("Gemini javobini tahlil qilishda xatolik yuz berdi.");
  }
}
