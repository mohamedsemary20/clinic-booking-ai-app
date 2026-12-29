import { prisma } from "./db";
import { clinic, dayNames, fmtEgp } from "./clinic";
import { availableSlots, nextDays } from "./slots";

// The assistant answers ONLY from clinic DB + knowledge base.
// With an API key it uses an OpenAI-compatible provider (Groq / Gemini /
// OpenRouter / OpenAI) grounded on the same context; without a key it
// uses a deterministic grounded fallback. It never invents prices and
// never gives medical advice.

export async function clinicContext() {
  const [services, doctors, hours, knowledge] = await Promise.all([
    prisma.service.findMany({ where: { active: true }, orderBy: { id: "asc" } }),
    prisma.doctor.findMany({ where: { active: true }, orderBy: { id: "asc" } }),
    prisma.workingHour.findMany({ orderBy: { dayOfWeek: "asc" } }),
    prisma.knowledgeEntry.findMany({ where: { active: true } }),
  ]);
  return { services, doctors, hours, knowledge };
}

type Ctx = Awaited<ReturnType<typeof clinicContext>>;

function contextText(c: Ctx) {
  return [
    `العيادة: ${clinic.name} ${clinic.tagline} — ${clinic.address} — تليفون ${clinic.phoneDisplay}`,
    "الخدمات والأسعار:",
    ...c.services.map((s) => `- ${s.name}: ${fmtEgp(s.priceEgp)} (${s.durationMin} دقيقة) — ${s.description}`),
    "الأطباء:",
    ...c.doctors.map((d) => `- ${d.name}، ${d.title} (${d.specialty})`),
    "مواعيد العمل:",
    ...c.hours.map((h) => `- ${dayNames[h.dayOfWeek]}: ${h.closed ? "إجازة" : `${h.openTime} إلى ${h.closeTime}`}`),
    "معلومات إضافية:",
    ...c.knowledge.map((k) => `- ${k.title}: ${k.content}`),
  ].join("\n");
}

const norm = (s: string) =>
  s.replace(/[إأآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").toLowerCase();

function findService(c: Ctx, text: string) {
  const t = norm(text);
  return c.services.find((s) => norm(s.name).split(" ").some((w) => w.length > 3 && t.includes(w)));
}

async function tryBookFromText(c: Ctx, text: string, source: string) {
  const phone = text.match(/01[0125]\d{8}/)?.[0];
  const service = findService(c, text);
  if (!phone || !service) return null;
  const days = nextDays(7);
  const day = days.find((d) => text.includes(dayNames[d.dayOfWeek])) || days[1];
  const timeMatch = text.match(/\b([01]?\d|2[0-3])(?::00)?\s*(صباحا|مساء|م|ص)?/);
  const doctor = c.doctors[0];
  const { closed, slots } = await availableSlots(day.date, doctor.id);
  if (closed || slots.length === 0)
    return `للأسف لا توجد مواعيد متاحة يوم ${dayNames[day.dayOfWeek]}. جرّب يومًا آخر أو احجز من صفحة الحجز.`;
  let time = slots[0];
  if (timeMatch) {
    let h = parseInt(timeMatch[1], 10);
    if (h < 10) h += 12; // "الساعة 5" in clinic hours means 17:00
    const wanted = `${String(h).padStart(2, "0")}:00`;
    if (slots.includes(wanted)) time = wanted;
    else return `الموعد ${wanted} غير متاح يوم ${dayNames[day.dayOfWeek]}. المتاح: ${slots.join("، ")}. اختر موعدًا وسأحجزه لك.`;
  }
  const nameMatch = text.match(/(?:اسمي|أنا)\s+([\u0600-\u06FF]+(?:\s+[\u0600-\u06FF]+)?)/);
  try {
    const b = await prisma.booking.create({
      data: {
        serviceId: service.id, doctorId: doctor.id,
        patientName: nameMatch?.[1] || "حجز عبر المساعد",
        phone, date: day.date, time, source,
      },
    });
    return `تم الحجز بنجاح ✅\nالخدمة: ${service.name} (${fmtEgp(service.priceEgp)})\nالطبيب: ${doctor.name}\nالموعد: ${dayNames[day.dayOfWeek]} ${day.date} الساعة ${time}\nرقم الحجز: ${b.id}\nسنتصل بك على ${phone} للتأكيد. للإلغاء أو التأجيل قبل الموعد بـ4 ساعات على الأقل مجانًا.`;
  } catch {
    return "هذا الموعد تم حجزه للتو. اختر موعدًا آخر من فضلك.";
  }
}

function fallbackAnswer(c: Ctx, text: string) {
  const t = norm(text);
  if (/(الم|وجع|تورم|نزيف|حساسيه|دواء|علاجي|تشخيص)/.test(t))
    return `أفهم إنك تعاني، لكن لا أستطيع تقديم نصيحة طبية. الأفضل تحجز كشفًا ليقيّم الطبيب حالتك، أو اتصل بالعيادة على ${clinic.phoneDisplay} لحالات الطوارئ. هل أحجز لك أقرب موعد؟`;
  const service = findService(c, text);
  if (service && /(سعر|بكام|كام|تكلفه|ثمن)/.test(t))
    return `${service.name}: ${fmtEgp(service.priceEgp)}، ومدة الجلسة حوالي ${service.durationMin} دقيقة. ${service.description}\nهل تريد أن أحجز لك موعدًا؟ اكتب اسمك ورقم موبايلك واليوم المناسب.`;
  if (/(سعر|اسعار|بكام)/.test(t))
    return "أسعارنا:\n" + c.services.map((s) => `- ${s.name}: ${fmtEgp(s.priceEgp)}`).join("\n") + "\nهل تريد حجز خدمة معينة؟";
  if (/(مواعيد|بتفتحوا|فاتحين|الساعه كام|اجازه)/.test(t))
    return "مواعيد العمل:\n" + c.hours.map((h) => `- ${dayNames[h.dayOfWeek]}: ${h.closed ? "إجازة" : `من ${h.openTime} إلى ${h.closeTime}`}`).join("\n");
  if (/(عنوان|مكان|فين|اوصل)/.test(t)) {
    const k = c.knowledge.find((x) => x.title.includes("العنوان"));
    return k ? k.content : clinic.address;
  }
  if (/(دفع|تقسيط|فيزا|انستا)/.test(t)) {
    const k = c.knowledge.find((x) => x.title.includes("الدفع"));
    if (k) return k.content;
  }
  if (/(الغاء|تاجيل|الغي)/.test(t)) {
    const k = c.knowledge.find((x) => x.title.includes("إلغاء"));
    if (k) return k.content;
  }
  if (/(دكتور|اطباء|مين)/.test(t))
    return "أطباؤنا:\n" + c.doctors.map((d) => `- ${d.name}، ${d.title}`).join("\n");
  if (/(حجز|احجز|موعد)/.test(t))
    return "بكل سرور. اكتب لي: الخدمة المطلوبة، اليوم المناسب، اسمك، ورقم موبايلك (مثال: احجز تنظيف يوم الأحد الساعة 5، اسمي أحمد علي، 01001234567) وسأحجز لك فورًا. أو احجز بنفسك من صفحة الحجز.";
  if (/(سلام|مرحبا|اهلا|صباح|مساء)/.test(t))
    return `أهلًا بك في ${clinic.name} ${clinic.tagline}. أقدر أساعدك في الأسعار والمواعيد والحجز. ما الذي تحتاجه؟`;
  return `أقدر أساعدك في أسعار الخدمات ومواعيد العمل والحجز. جرّب تسأل: "بكام التبييض؟" أو "مواعيدكم إيه؟" أو اكتب "عايز أحجز". ولو سؤالك خارج ذلك، اتصل بنا على ${clinic.phoneDisplay} وسيرد عليك فريق العيادة.`;
}

// Provider order per RESEARCH.md: Gemini (Egypt, no card, best Arabic)
// → Groq → OpenRouter free → OpenAI. All OpenAI-compatible.
function provider() {
  if (process.env.GEMINI_API_KEY)
    return { key: process.env.GEMINI_API_KEY, base: "https://generativelanguage.googleapis.com/v1beta/openai", model: process.env.AI_MODEL || "gemini-3.8-flash" };
  if (process.env.GROQ_API_KEY)
    return { key: process.env.GROQ_API_KEY, base: "https://api.groq.com/openai/v1", model: process.env.AI_MODEL || "openai/gpt-oss-120b" };
  if (process.env.OPENROUTER_API_KEY)
    return { key: process.env.OPENROUTER_API_KEY, base: "https://openrouter.ai/api/v1", model: process.env.AI_MODEL || "openrouter/free" };
  if (process.env.OPENAI_API_KEY)
    return { key: process.env.OPENAI_API_KEY, base: process.env.AI_BASE_URL || "https://api.openai.com/v1", model: process.env.AI_MODEL || "gpt-4o-mini" };
  return null;
}

export async function assistantReply(text: string, source = "web") {
  const c = await clinicContext();
  // Booking creation is deterministic code, never left to the LLM.
  const booked = await tryBookFromText(c, text, source === "whatsapp" ? "whatsapp" : "ai-chat");
  if (booked) return booked;

  const p = provider();
  if (!p) return fallbackAnswer(c, text);
  try {
    const res = await fetch(`${p.base}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${p.key}` },
      body: JSON.stringify({
        model: p.model,
        temperature: 0.2,
        messages: [
          {
            role: "system",
            content: `أنت مساعد ${clinic.name} ${clinic.tagline}. أجب بالعربية المصرية المهذبة وباختصار، فقط من المعلومات التالية. لا تخترع أسعارًا أو مواعيد. لا تقدم نصيحة طبية؛ حوّل الحالات الطبية لحجز كشف أو الاتصال بالعيادة. لو المعلومة غير موجودة قل إن فريق العيادة سيرد واذكر رقم الهاتف. للحجز اطلب: الخدمة واليوم والاسم ورقم الموبايل.\n\n${contextText(c)}`,
          },
          { role: "user", content: text },
        ],
      }),
    });
    if (!res.ok) return fallbackAnswer(c, text);
    const data = await res.json();
    return data.choices?.[0]?.message?.content?.trim() || fallbackAnswer(c, text);
  } catch {
    return fallbackAnswer(c, text);
  }
}
