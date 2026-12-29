import { prisma } from "./db";
import { clinic, dayNames } from "./clinic";
import { availableSlots, cairoNow, addDays, dayOfWeekOf } from "./slots";

// Clinic assistant. Two layers, both grounded ONLY in clinic DB + KB:
// 1) A deterministic Egyptian-Arabic conversation engine with session
//    memory (booking flow step-by-step, prices, hours, doctors, payment,
//    cancel/change). This is what runs with NO API key — it must feel
//    like a good receptionist, not a keyword bot.
// 2) An optional LLM (Gemini first, then Groq/OpenRouter/OpenAI, all
//    OpenAI-compatible) for off-script questions, given the same clinic
//    facts + conversation history. Prices/bookings never depend on it,
//    and any reply inventing a price is discarded for the fallback.
// It never invents clinic facts and never gives medical advice.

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
type Service = Ctx["services"][number];
type Doctor = Ctx["doctors"][number];

export type AssistantResult = { reply: string; quickReplies: string[]; mode?: "scripted" | "llm" | "fallback" };

// ---------- text normalisation (Egyptian dialect + Franco-Arabic) ----------
const FRANCO: Record<string, string> = {
  bekam: "بكام", bkam: "بكام", kam: "كام", tabyeed: "تبييض", tabyid: "تبييض",
  tanzif: "تنظيف", tandeef: "تنظيف", tandif: "تنظيف", hagz: "حجز", ahgez: "احجز",
  a7gez: "احجز", mawa3id: "مواعيد", maw3id: "موعد", enwan: "عنوان", "3enwan": "عنوان",
  kashf: "كشف", hashw: "حشو", zara3a: "زراعه", taqwim: "تقويم", veneer: "فينير",
  asnan: "اسنان", bokra: "بكره", bokrah: "بكره", elnaharda: "النهارده",
  shokran: "شكرا", salam: "سلام", ezayak: "ازيك", "3ayez": "عايز", ayez: "عايز",
  doctor: "دكتور", doctora: "دكتوره", se3r: "سعر", as3ar: "اسعار",
};
export function norm(s: string) {
  let t = s
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[إأآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي")
    .replace(/ؤ/g, "و").replace(/ئ/g, "ي")
    .toLowerCase();
  t = t.split(/\s+/).map((w) => FRANCO[w.replace(/[؟?!.,]/g, "")] || w).join(" ");
  return t.replace(/[؟?!.,،؛:()"«»]/g, " ").replace(/\s+/g, " ").trim();
}
const has = (t: string, ...words: string[]) => words.some((w) => t.includes(w));

const egp = (n: number) => `${n.toLocaleString("en-US")} جنيه`;
function fmtTime(t: string) {
  const h = Number(t.split(":")[0]);
  if (h === 12) return "12 الضهر";
  if (h < 12) return `${h} الصبح`;
  return `${h - 12} ${h - 12 <= 4 ? "العصر" : "بالليل"}`;
}
const fmtDate = (date: string) => {
  const [, m, d] = date.split("-");
  return `${dayNames[dayOfWeekOf(date)]} ${Number(d)}/${Number(m)}`;
};

// ---------- entity extraction ----------
const SERVICE_SYNONYMS: [RegExp, string][] = [
  [/كشف|استشار|فحص/, "كشف"],
  [/تنظيف|تنضيف|تلميع|جير/, "تنظيف"],
  [/تبييض|تبيض/, "تبييض"],
  [/حشو/, "حشو"],
  [/عصب|جذور/, "جذور"],
  [/زراع|زرع/, "زراع"],
  [/تقويم/, "تقويم"],
  [/فينير|قشر|لومينير/, "فينير"],
];
function findService(c: Ctx, t: string): Service | undefined {
  for (const [re, key] of SERVICE_SYNONYMS)
    if (re.test(t)) {
      const s = c.services.find((x: Service) => norm(x.name).includes(key));
      if (s) return s;
    }
  const GENERIC = new Set(["اسنان", "الاسنان", "طب", "تجميل", "علاج", "جلسه", "خدمه"]);
  return c.services.find((s: Service) =>
    norm(s.name).split(" ").some((w) => w.length >= 3 && !GENERIC.has(w) && t.includes(w)));
}
function findDoctor(c: Ctx, t: string): Doctor | undefined {
  return c.doctors.find((d: Doctor) => {
    const first = norm(d.name).replace(/^د\s*/, "").split(" ")[0];
    return first.length >= 3 && t.includes(first);
  });
}
// Sensible default doctor per service specialty; user can override by name.
function defaultDoctor(c: Ctx, service?: Service): Doctor {
  const bySpec = (kw: string) => c.doctors.find((d: Doctor) => norm(d.specialty + d.title).includes(kw));
  if (service) {
    const n = norm(service.name);
    if (n.includes("تقويم")) return bySpec("تقويم") || c.doctors[0];
    if (n.includes("جذور") || n.includes("حشو")) return bySpec("جذور") || c.doctors[0];
    if (n.includes("زراع") || n.includes("فينير") || n.includes("تبييض")) return bySpec("تجميل") || c.doctors[0];
  }
  return c.doctors[0];
}
function findPhone(raw: string): string | undefined {
  const digits = norm(raw).replace(/[\s-]/g, "");
  const m = digits.match(/(?:\+?20)?(01[0125]\d{8})/);
  return m?.[1];
}
const DAY_WORDS: [RegExp, number][] = [
  [/الاحد|يوم حد\b/, 0], [/الاتنين|الاثنين/, 1], [/التلات|الثلاثاء/, 2],
  [/الاربع|الاربعاء/, 3], [/الخميس/, 4], [/الجمعه/, 5], [/السبت/, 6],
];
function findDate(t: string): string | undefined {
  const today = cairoNow().date;
  if (has(t, "بعد بكره", "بعد بكرا")) return addDays(today, 2);
  if (has(t, "بكره", "بكرا", "غدا")) return addDays(today, 1);
  if (has(t, "النهارده", "انهارده", "اليوم", "دلوقتي")) return today;
  const dm = t.match(/\b(\d{1,2})[/-](\d{1,2})\b/);
  if (dm) {
    const y = Number(today.slice(0, 4));
    let cand = `${y}-${dm[2].padStart(2, "0")}-${dm[1].padStart(2, "0")}`;
    if (cand < today) cand = `${y + 1}-${cand.slice(5)}`;
    return cand;
  }
  for (const [re, dow] of DAY_WORDS)
    if (re.test(t)) {
      let add = (dow - dayOfWeekOf(today) + 7) % 7;
      if (add === 0) add = 7; // "يوم السبت" said on Saturday = next Saturday
      return addDays(today, add);
    }
  return undefined;
}
const NUM_WORDS: Record<string, number> = {
  واحده: 1, اتنين: 2, تلاته: 3, اربعه: 4, خمسه: 5, سته: 6, سبعه: 7,
  تمانيه: 8, تسعه: 9, عشره: 10, حداشر: 11, اتناشر: 12,
};
function findTime(t: string): string | undefined {
  let h: number | undefined;
  const m = t.match(/(?:الساعه\s*)?(\d{1,2})(?::(\d{2}))?\s*(الصبح|صباحا|الضهر|العصر|المغرب|بالليل|مساء)?/);
  const word = Object.entries(NUM_WORDS).find(([w]) => new RegExp(`الساعه\\s*${w}|\\b${w}\\b`).test(t) && has(t, "الساعه"));
  if (word) h = word[1];
  else if (m && (t.includes("الساعه") || m[2] || m[3])) h = Number(m[1]);
  if (h === undefined) return undefined;
  if (has(t, "الصبح", "صباحا")) { /* keep */ }
  else if (h < 10) h += 12; // clinic hours: "الساعة 5" = 17:00
  if (h < 0 || h > 23) return undefined;
  return `${String(h).padStart(2, "0")}:00`;
}
function findName(raw: string, t: string): string | undefined {
  const m = raw.match(/(?:اسمي|انا|أنا)\s+([\u0600-\u06FF]+(?:\s+[\u0600-\u06FF]+){0,2})/);
  if (m && !has(norm(m[1]), "عايز", "محتاج", "تمام", "كويس"))
    return m[1].trim().replace(/\s+(رقمي|رقم|موبايلي|تليفوني).*$/, "");
  return undefined;
}

// ---------- session state ----------
type State = {
  step?: "service" | "day" | "time" | "name" | "phone" | "confirm" | "cancel_phone" | "cancel_confirm";
  serviceId?: number; doctorId?: number; date?: string; time?: string;
  name?: string; phone?: string; lastServiceId?: number;
  offerBook?: boolean; cancelBookingId?: number; greeted?: boolean;
};
async function loadState(sid: string): Promise<State> {
  try {
    const row = await prisma.chatSession.findUnique({ where: { sessionId: sid } });
    return row ? JSON.parse(row.state || "{}") : {};
  } catch { return {}; }
}
async function saveState(sid: string, st: State) {
  try {
    const existing = await prisma.chatSession.findUnique({ where: { sessionId: sid } });
    if (existing) await prisma.chatSession.update({ where: { sessionId: sid }, data: { state: JSON.stringify(st) } });
    else await prisma.chatSession.create({ data: { sessionId: sid, state: JSON.stringify(st) } });
  } catch { /* state is best-effort; chat still works stateless */ }
}

// ---------- booking flow ----------
const QUICK = {
  main: ["عايز أحجز", "الأسعار", "مواعيدكم إيه؟", "العنوان فين؟"],
  services: ["كشف", "تنظيف", "تبييض", "حشو"],
  days: ["النهارده", "بكره", "السبت", "الأحد"],
  yesNo: ["أيوه أكّد الحجز", "لأ غيّر الموعد"],
};
function askNext(c: Ctx, st: State): AssistantResult {
  if (!st.serviceId) {
    st.step = "service";
    return { reply: "تمام، نحجز. إيه الخدمة اللي محتاجها؟ عندنا كشف، تنظيف وتلميع، تبييض، حشو، علاج عصب، زراعة، تقويم شفاف وفينير.", quickReplies: QUICK.services };
  }
  if (!st.date) {
    st.step = "day";
    const s = c.services.find((x: Service) => x.id === st.serviceId);
    return { reply: `تمام، ${s?.name}. تحب تيجي إمتى؟ النهارده ولا بكره ولا يوم معين؟ (الجمعة إجازة)`, quickReplies: QUICK.days };
  }
  if (!st.time) { st.step = "time"; return { reply: "", quickReplies: [] }; } // filled by caller with slots
  if (!st.name) {
    st.step = "name";
    return { reply: "تمام. الاسم إيه عشان أسجل الحجز؟", quickReplies: [] };
  }
  if (!st.phone) {
    st.step = "phone";
    return { reply: `أهلًا يا ${st.name.split(" ")[0]}. ورقم موبايلك إيه عشان نأكد معاك؟`, quickReplies: [] };
  }
  st.step = "confirm";
  const s = c.services.find((x: Service) => x.id === st.serviceId);
  const d = c.doctors.find((x: Doctor) => x.id === st.doctorId) || defaultDoctor(c, s);
  return {
    reply: `أكّد معايا كده:\n${s?.name} (${egp(s?.priceEgp || 0)}) مع ${d.name}\n${fmtDate(st.date)} الساعة ${fmtTime(st.time)}\nباسم ${st.name} — ${st.phone}\nأحجزها؟`,
    quickReplies: QUICK.yesNo,
  };
}
async function askTime(c: Ctx, st: State, note = ""): Promise<AssistantResult> {
  const s = c.services.find((x: Service) => x.id === st.serviceId);
  const doctor = c.doctors.find((x: Doctor) => x.id === st.doctorId) || defaultDoctor(c, s);
  st.doctorId = doctor.id;
  const { closed, slots } = await availableSlots(st.date!, doctor.id);
  if (closed) {
    const closedDay = fmtDate(st.date!);
    st.date = undefined; st.step = "day";
    return { reply: `${note}${closedDay} إجازة عندنا للأسف. تحب يوم تاني؟ إحنا شغالين كل الأيام ما عدا الجمعة، من 10 الصبح لـ10 بالليل.`, quickReplies: QUICK.days };
  }
  if (!slots.length) {
    const fullDay = fmtDate(st.date!);
    st.date = undefined; st.step = "day";
    return { reply: `${note}للأسف ${fullDay} مليان على الآخر مع ${doctor.name}. تحب نجرب يوم تاني؟`, quickReplies: QUICK.days };
  }
  st.step = "time";
  const shown = slots.slice(0, 8);
  return {
    reply: `${note}${fmtDate(st.date!)} متاح: ${shown.map(fmtTime).join("، ")}${slots.length > shown.length ? " وغيرهم" : ""}. يناسبك الساعة كام؟`,
    quickReplies: shown.slice(0, 4).map((x) => `الساعة ${fmtTime(x)}`),
  };
}
async function advanceBooking(c: Ctx, st: State, source: string): Promise<AssistantResult> {
  // Validate chosen time against real availability before confirming.
  if (st.serviceId && st.date && st.time) {
    const s = c.services.find((x: Service) => x.id === st.serviceId);
    const doctor = c.doctors.find((x: Doctor) => x.id === st.doctorId) || defaultDoctor(c, s);
    st.doctorId = doctor.id;
    const { closed, slots } = await availableSlots(st.date, doctor.id);
    if (closed || !slots.includes(st.time)) {
      const wanted = fmtTime(st.time);
      st.time = undefined;
      if (closed) return askTime(c, st);
      return askTime(c, st, `الساعة ${wanted} مش متاحة ${fmtDate(st.date)} للأسف. `);
    }
  }
  if (st.serviceId && st.date && !st.time) return askTime(c, st);
  return askNext(c, st);
}
async function createBooking(c: Ctx, st: State, source: string): Promise<AssistantResult> {
  const s = c.services.find((x: Service) => x.id === st.serviceId)!;
  const doctor = c.doctors.find((x: Doctor) => x.id === st.doctorId) || defaultDoctor(c, s);
  try {
    const b = await prisma.booking.create({
      data: {
        serviceId: s.id, doctorId: doctor.id, patientName: st.name!, phone: st.phone!,
        date: st.date!, time: st.time!, source: source === "whatsapp" ? "whatsapp" : "ai-chat",
      },
    });
    const firstName = st.name?.split(" ")[0] || "";
    const bookedPhone = st.phone;
    for (const k of Object.keys(st)) delete (st as any)[k];
    st.lastServiceId = s.id; st.greeted = true;
    return {
      reply: `تم يا ${firstName}، حجزك اتسجل ✅\n${s.name} مع ${doctor.name} — ${fmtDate(b.date)} الساعة ${fmtTime(b.time)}\nرقم الحجز ${b.id}، وهنكلمك على ${bookedPhone} للتأكيد قبل الموعد.\nلو حصل ظرف، الإلغاء أو التأجيل مجانًا لحد 4 ساعات قبل الموعد.`,
      quickReplies: ["العنوان فين؟", "مواعيدكم إيه؟"],
    };
  } catch {
    st.time = undefined;
    return askTime(c, st, "الموعد ده اتحجز من ثواني للأسف. ");
  }
}

// ---------- factual answers ----------
function hoursSummary(c: Ctx) {
  const open = c.hours.filter((h: any) => !h.closed);
  const closed = c.hours.filter((h: any) => h.closed);
  const same = open.every((h: any) => h.openTime === open[0].openTime && h.closeTime === open[0].closeTime);
  if (same)
    return `شغالين كل يوم من ${fmtTime(open[0].openTime)} لـ${fmtTime(open[0].closeTime)}${closed.length ? `، ما عدا ${closed.map((h: any) => dayNames[h.dayOfWeek]).join(" و")} إجازة` : ""}.`;
  return c.hours.map((h: any) => `${dayNames[h.dayOfWeek]}: ${h.closed ? "إجازة" : `${fmtTime(h.openTime)} لـ${fmtTime(h.closeTime)}`}`).join("\n");
}
function knowledge(c: Ctx, kw: string) {
  return c.knowledge.find((k: any) => norm(k.title + " " + k.content).includes(kw));
}

// ---------- main deterministic engine ----------
// Returns null when the message is off-script (LLM / warm fallback then).
async function engine(c: Ctx, st: State, raw: string, source: string): Promise<AssistantResult | null> {
  const t = norm(raw);
  const service = findService(c, t);
  const doctor = findDoctor(c, t);
  const phone = findPhone(raw);
  const date = findDate(t);
  const time = findTime(t);
  const yes = /^(اه|ايوه|ايوا|تمام|اوك|ok|موافق|اكد|اكدها|احجزها|يلا|ماشي|حاضر)(\s|$)/.test(t);
  const no = /^(لا|مش دلوقتي|بعدين|خلاص)(\s|$)/.test(t);

  // --- inside cancel flow ---
  if (st.step === "cancel_phone") {
    if (!phone) return { reply: "اكتب رقم الموبايل اللي حجزت بيه (11 رقم بيبدأ بـ01) وأنا ألاقي الحجز.", quickReplies: [] };
    const bookings = await prisma.booking.findMany({ where: { phone, status: "pending" }, orderBy: { id: "desc" } });
    const upcoming = bookings.filter((b: any) => b.date >= cairoNow().date);
    if (!upcoming.length) {
      delete st.step;
      return { reply: `مش لاقي حجز جاي على الرقم ده. لو الحجز باسم أو رقم تاني قولي، أو كلمنا على ${clinic.phoneDisplay} وهنساعدك.`, quickReplies: QUICK.main };
    }
    const b = upcoming[0];
    const s = c.services.find((x: Service) => x.id === b.serviceId);
    st.step = "cancel_confirm"; st.cancelBookingId = b.id;
    return { reply: `لقيت حجز ${s?.name || ""} ${fmtDate(b.date)} الساعة ${fmtTime(b.time)} باسم ${b.patientName}. ألغيه؟`, quickReplies: ["أيوه الغيه", "لأ سيبه"] };
  }
  if (st.step === "cancel_confirm") {
    if (yes || has(t, "الغيه", "الغي")) {
      await prisma.booking.update({ where: { id: st.cancelBookingId }, data: { status: "cancelled" } });
      delete st.step; delete st.cancelBookingId;
      return { reply: "تمام، الحجز اتلغى. لو حبيت تحجز في وقت تاني أنا موجود.", quickReplies: QUICK.main };
    }
    delete st.step; delete st.cancelBookingId;
    return { reply: "تمام، سيبته زي ما هو. محتاج حاجة تانية؟", quickReplies: QUICK.main };
  }

  // --- cancel / change intent ---
  if (has(t, "الغي الحجز", "الغاء الحجز", "عايز الغي", "احذف الحجز") || (has(t, "الغي") && has(t, "حجز", "موعد", "معاد"))) {
    st.step = "cancel_phone";
    return { reply: "حاضر، ألغي لك. رقم الموبايل اللي حجزت بيه إيه؟", quickReplies: [] };
  }
  if (has(t, "اغير معادي", "اغير الموعد", "اجل الحجز", "تاجيل", "انقل الحجز", "اغير الحجز")) {
    st.step = "cancel_phone";
    return { reply: "تمام، نغيّره. ألغي القديم الأول وبعدين نحجز معاد جديد. رقم موبايلك اللي حجزت بيه إيه؟", quickReplies: [] };
  }

  // --- anxiety / general advice / symptoms: off-script -> LLM ---
  // These must NOT be swallowed by keyword branches (e.g. "قلقان من دكتور
  // الاسنان، تنصحني بايه قبل ما اجي؟" is not a booking for زراعة).
  const emotional = has(t, "قلقان", "قلق", "خايف", "خوف", "متوتر", "توتر", "بنام", "النوم", "ارق", "مرعوب", "رهبه", "فوبيا", "مكسوف", "محرج", "مش مرتاح");
  const advice = has(t, "تنصحني", "نصيحه", "اعمل ايه", "رايك", "اتعامل ازاي", "ازاي اتعامل", "ازاي استعد", "استعد ازاي", "طبيعي ان", "هل طبيعي", "احافظ علي", "روتين", "فرشاه", "معجون", "مضمضه", "خيط الاسنان");
  if ((emotional || advice) && !has(t, "احجز", "الغي")) return null;

  // --- medical: never advise in script; LLM/fallback routes to a visit ---
  const medical = has(t, "وجع", "بيوجع", "ورم", "تورم", "نزيف", "بينزف", "مسكن", "مضاد حيوي", "حساسيه", "حساسه", "خراج", "اتكسر", "سخونيه", "صديد", "طقطقه", "ريحه وحشه", "نبض في") || /(^|\s)(الم|دواء|دوا|كسر)(\s|$)/.test(t);
  const wantsBook = has(t, "احجز", "حجز", "موعد", "معاد") ||
    (has(t, "اجي", "زياره") && (!!date || !!time || has(t, "عايز", "عاوز", "احب", "ممكن اجي")));
  if (medical && !wantsBook) {
    // Keep the كشف offer armed so "أيوه احجز" works after the LLM reply.
    st.offerBook = true; st.lastServiceId = c.services.find((s: Service) => norm(s.name).includes("كشف"))?.id;
    return null;
  }

  // --- inside booking flow: treat message as the answer ---
  const inFlow = !!st.step; // cancel steps returned above
  const questionInterrupt = has(t, "بكام", "سعر", "اسعار", "مواعيد", "عنوان", "فين", "تقسيط", "فيزا") && !yes;
  if (inFlow && has(t, "سيبك", "مش عايز اكمل", "الغي") && !has(t, "حجز")) {
    Object.assign(st, { greeted: true }); delete st.step;
    return { reply: "تمام، وقفنا الحجز. لو احتجت أي حاجة تانية قولي.", quickReplies: QUICK.main };
  }
  if (inFlow && !questionInterrupt) {
    if (service) st.serviceId = service.id;
    if (doctor) st.doctorId = doctor.id;
    if (date) st.date = date;
    if (time) st.time = time;
    if (phone) st.phone = phone;
    const name = findName(raw, t);
    if (name) st.name = name;
    else if (st.step === "name" && /^[\u0600-\u06FF\s]{3,40}$/.test(raw.trim()) && !service && !date)
      st.name = raw.trim();
    if (st.step === "confirm") {
      if (yes) return createBooking(c, st, source);
      if (no || has(t, "غير")) {
        st.time = undefined; st.date = undefined;
        return { reply: "تمام، نغيّر إيه؟ اليوم ولا الساعة؟ قولي اليوم والساعة اللي يناسبوك.", quickReplies: QUICK.days };
      }
    }
    if (st.step === "phone" && !phone && /\d/.test(t))
      return { reply: "الرقم ده شكله ناقص. اكتبه 11 رقم بيبدأ بـ01، زي 01001234567.", quickReplies: [] };
    if (st.step === "time" && !time && !date && !service)
      return askTime(c, st, yes ? "تمام، " : "معلش، مفهمتش الساعة. ");
    return advanceBooking(c, st, source);
  }

  // --- accept a booking offer ("أيوه احجز" after price/medical) ---
  if ((yes || has(t, "احجزها", "احجزه")) && (st.offerBook || st.lastServiceId) && !service) {
    st.offerBook = false;
    if (st.lastServiceId) st.serviceId = st.lastServiceId;
    if (date) st.date = date;
    if (time) st.time = time;
    return advanceBooking(c, st, source);
  }
  if (no && st.offerBook) {
    st.offerBook = false;
    return { reply: "تمام، براحتك. لو احتجت تعرف سعر أو معاد في أي وقت أنا هنا.", quickReplies: QUICK.main };
  }

  // --- booking intent (may carry partial info) ---
  if (wantsBook || (service && (date || time))) {
    if (service) st.serviceId = service.id;
    else if (st.lastServiceId && has(t, "احجزه", "احجزها", "ده", "دي")) st.serviceId = st.lastServiceId;
    if (doctor) st.doctorId = doctor.id;
    if (date) st.date = date;
    if (time) st.time = time;
    if (phone) st.phone = phone;
    const name = findName(raw, t);
    if (name) st.name = name;
    st.offerBook = false;
    return advanceBooking(c, st, source);
  }

  // --- duration follow-up ("بياخد وقت قد ايه؟") ---
  if (has(t, "وقت قد", "بياخد وقت", "مده", "بيستغرق", "كام دقيقه", "قد ايه وقت")) {
    const s = service || c.services.find((x: Service) => x.id === st.lastServiceId);
    if (s) {
      st.lastServiceId = s.id; st.offerBook = true;
      const extra = norm(s.name).includes("تبييض") ? " ويفضل تبعد عن المشروبات الملونة 48 ساعة بعدها." : "";
      return { reply: `${s.name} بياخد حوالي ${s.durationMin} دقيقة في العيادة.${extra} تحب أحجز لك؟`, quickReplies: ["أيوه احجز", "الأسعار"] };
    }
  }

  // --- prices ---
  if (has(t, "اشعه", "بانوراما") && has(t, "بكام", "سعر", "كام", "تشمل", "يشمل")) {
    const k = knowledge(c, "اشعه");
    if (k) return { reply: `${k.content} تحب تحجز كشف؟`, quickReplies: ["أيوه احجز كشف", "الأسعار"] };
  }
  if (has(t, "بكام", "سعر", "اسعار", "تكلفه", "تكلف", "كام فلوس", "بقد ايه")) {
    if (service) {
      st.lastServiceId = service.id; st.offerBook = true;
      return {
        reply: `${service.name} بـ${egp(service.priceEgp)}، وبياخد حوالي ${service.durationMin} دقيقة. ${service.description}\nتحب أحجز لك معاد؟`,
        quickReplies: ["أيوه احجز", "مواعيدكم إيه؟", "العنوان فين؟"],
      };
    }
    return {
      reply: "دي أسعارنا:\n" + c.services.map((s: Service) => `• ${s.name}: ${egp(s.priceEgp)}`).join("\n") + "\nتحب تحجز خدمة معينة؟",
      quickReplies: QUICK.services,
    };
  }
  if (service && has(t, "ايه", "عباره", "بتعملوا", "عندكم", "متاح")) {
    st.lastServiceId = service.id; st.offerBook = true;
    return { reply: `أيوه، عندنا ${service.name} بـ${egp(service.priceEgp)}. ${service.description} تحب أحجز لك؟`, quickReplies: ["أيوه احجز", "الأسعار"] };
  }

  // --- hours ---
  if (has(t, "شغالين", "فاتحين", "بتفتحوا", "مواعيد", "بتقفلوا", "اجازه", "الساعه كام بتفتح")) {
    const dayAsked = DAY_WORDS.find(([re]) => re.test(t));
    if (dayAsked) {
      const h = c.hours.find((x: any) => x.dayOfWeek === dayAsked[1]);
      if (h?.closed) return { reply: `لا، ${dayNames[dayAsked[1]]} إجازة عندنا. باقي الأيام شغالين من 10 الصبح لـ10 بالليل. تحب تحجز يوم تاني؟`, quickReplies: QUICK.days };
      if (h) return { reply: `أيوه، ${dayNames[dayAsked[1]]} شغالين من ${fmtTime(h.openTime)} لـ${fmtTime(h.closeTime)}. تحب أحجز لك؟`, quickReplies: ["عايز أحجز", "الأسعار"] };
    }
    if (has(t, "النهارده", "انهارده")) {
      const h = c.hours.find((x: any) => x.dayOfWeek === dayOfWeekOf(cairoNow().date));
      if (h?.closed) return { reply: `النهارده إجازة للأسف. ${hoursSummary(c)}`, quickReplies: QUICK.days };
      if (h) return { reply: `أيوه فاتحين النهاردة لحد ${fmtTime(h.closeTime)}. تحب أحجز لك معاد النهاردة؟`, quickReplies: ["عايز أحجز", "العنوان فين؟"] };
    }
    return { reply: hoursSummary(c) + " تحب أحجز لك معاد؟", quickReplies: ["عايز أحجز", "الأسعار"] };
  }

  // --- location ---
  if (has(t, "مترو")) return { reply: "أقرب محطة مترو هي الاستاد، والعيادة في 14 شارع مصطفى النحاس بمدينة نصر، الدور الثالث. تحب أحجز لك؟", quickReplies: ["عايز أحجز", "مواعيدكم إيه؟"] };
  if (has(t, "جراج", "اركن", "ركنه", "باركينج")) return { reply: "أيوه، فيه جراج مدفوع تحت المبنى على طول. العيادة في الدور الثالث، 14 شارع مصطفى النحاس، مدينة نصر.", quickReplies: ["عايز أحجز", "مواعيدكم إيه؟"] };
  if (has(t, "عنوان", "مكانكم", "فينكم", "اوصل", "لوكيشن", "مكان العياده") || /(^|\s)فين(\s|$)/.test(t)) {
    const k = knowledge(c, "العنوان");
    return { reply: `${k?.content || clinic.address} تحب أحجز لك معاد؟`, quickReplies: ["عايز أحجز", "مواعيدكم إيه؟"] };
  }

  // --- payment / insurance / discounts ---
  if (has(t, "تامين")) return { reply: `معنديش معلومة مؤكدة عن التعامل مع شركات التأمين، فمش عايز أقولك حاجة غلط. كلمنا على ${clinic.phoneDisplay} وهنأكد لك على طول. اللي أعرفه إننا بنقبل كاش وفيزا وإنستا باي.`, quickReplies: ["الأسعار", "عايز أحجز"] };
  if (has(t, "خصم", "خصومات", "عروض", "عرض")) return { reply: `مش مذكور عندي خصم شغال دلوقتي، فالأسعار اللي بقولها هي المعلنة. لو فيه عرض جديد فريق العيادة هيأكده لك على ${clinic.phoneDisplay}. تحب تعرف سعر خدمة معينة؟`, quickReplies: QUICK.services };
  if (has(t, "تقسيط", "اقساط", "دفعات")) {
    const k = knowledge(c, "تقسيط");
    return { reply: `${k?.content || "التقسيط متاح للزراعة والتقويم والفينير على دفعات أثناء خطة العلاج."} تحب تحجز كشف ونرتب الخطة؟`, quickReplies: ["أيوه احجز كشف", "الأسعار"] };
  }
  if (has(t, "فيزا", "انستا", "كاش", "دفع", "ادفع", "محفظه")) {
    const k = knowledge(c, "الدفع");
    return { reply: k?.content || "بنقبل كاش وفيزا وإنستا باي.", quickReplies: ["عايز أحجز", "الأسعار"] };
  }
  if (has(t, "تعقيم", "نضافه", "نظافه")) {
    const k = knowledge(c, "تعقيم");
    if (k) return { reply: k.content, quickReplies: ["عايز أحجز", "الأسعار"] };
  }

  // --- doctors ---
  if (doctor) {
    return { reply: `${doctor.name} — ${doctor.title}، تخصص ${doctor.specialty}. ${doctor.bio} تحب أحجز لك مع ${doctor.name.split(" ")[1] || doctor.name}؟`, quickReplies: ["عايز أحجز", "الأسعار"] };
  }
  if (has(t, "اطباء", "الدكاتره", "اسم الدكتور", "دكتور مين", "مين بيشتغل") || /(^|\s)مين\s+(الدكتور|الدكتوره|عندكم)/.test(t)) {
    if (service) {
      const d = defaultDoctor(c, service);
      st.lastServiceId = service.id;
      return { reply: `${service.name} بيعمله ${d.name} (${d.title}). تحب أحجز لك معاه؟`, quickReplies: ["أيوه احجز", "الأسعار"] };
    }
    return {
      reply: "عندنا 3 دكاترة:\n" + c.doctors.map((d: Doctor) => `• ${d.name} — ${d.title}`).join("\n") + "\nتحب تحجز مع حد معين؟",
      quickReplies: ["عايز أحجز", "الأسعار"],
    };
  }

  // --- identity / greeting / thanks / bye ---
  if (has(t, "انت مين", "انتي مين", "بتعمل ايه", "انت ايه", "اسمك ايه"))
    return { reply: `أنا مساعد ${clinic.name} ${clinic.tagline}. أقدر أقولك الأسعار والمواعيد وأحجز لك معاد على طول. محتاج إيه؟`, quickReplies: QUICK.main };
  if (has(t, "ازيك", "عامل ايه", "اخبارك"))
    return { reply: "تمام الحمد لله، إزيك إنت؟ أقدر أساعدك في حجز أو سعر خدمة أو مواعيدنا. تحب إيه؟", quickReplies: QUICK.main };
  if (has(t, "السلام عليكم", "مرحبا", "اهلا", "هاي", "صباح الخير", "مساء الخير", "هلا") || /(^|\s)سلام(\s|$)/.test(t)) {
    const first = !st.greeted; st.greeted = true;
    return { reply: `${first ? "وعليكم السلام، " : ""}أهلًا بيك في ${clinic.name}. أقدر أساعدك في الأسعار والمواعيد والحجز. تحب إيه؟`, quickReplies: QUICK.main };
  }
  if (has(t, "شكرا", "تسلم", "ميرسي", "thanks"))
    return { reply: "العفو، تحت أمرك في أي وقت. لو احتجت تحجز أو تسأل عن حاجة أنا موجود.", quickReplies: QUICK.main };
  if (has(t, "مع السلامه", "باي", "سلامات"))
    return { reply: "مع السلامة، نورتنا. لو احتجت أي حاجة كلمنا أو ابعت هنا.", quickReplies: [] };
  if (has(t, "تمام", "ماشي", "اوك") && t.split(" ").length <= 3)
    return { reply: "تمام. تحب أكمل معاك في حاجة؟ أقدر أحجز لك أو أقولك الأسعار والمواعيد.", quickReplies: QUICK.main };

  if (phone || findName(raw, t)) {
    if (phone) st.phone = phone;
    const nm = findName(raw, t);
    if (nm) st.name = nm;
    return advanceBooking(c, st, source);
  }
  if (service && t.split(" ").length <= 5) {
    st.lastServiceId = service.id; st.offerBook = true;
    return { reply: `${service.name} بـ${egp(service.priceEgp)} وبياخد حوالي ${service.durationMin} دقيقة. تحب أحجز لك معاد؟`, quickReplies: ["أيوه احجز", "مواعيدكم إيه؟"] };
  }
  // anything else (general, off-topic, long sentences) -> LLM / fallback

  return null; // off-script → LLM if configured, else warm fallback
}

// ---------- LLM layer (off-script only, grounded, history-aware) ----------
function contextText(c: Ctx) {
  return [
    `العيادة: ${clinic.name} ${clinic.tagline} — ${clinic.address} — تليفون ${clinic.phoneDisplay}`,
    "الخدمات والأسعار:",
    ...c.services.map((s: Service) => `- ${s.name}: ${egp(s.priceEgp)} (${s.durationMin} دقيقة) — ${s.description}`),
    "الأطباء:",
    ...c.doctors.map((d: Doctor) => `- ${d.name}، ${d.title} (${d.specialty}). ${d.bio}`),
    `مواعيد العمل: ${hoursSummary(c)}`,
    "معلومات إضافية:",
    ...c.knowledge.map((k: any) => `- ${k.title}: ${k.content}`),
  ].join("\n");
}
type Provider = { name: string; key: string; base: string; models: string[] };
// Provider chain (env-driven, all OpenAI-compatible). Order: Gemini first
// (best Arabic, free from Egypt), then free-no-card providers, then the rest.
// Free tiers verified Dec 2026: Groq (no card, 10 RPM/100 RPD per model),
// OpenRouter :free models (no card, 20 RPM/50 RPD), SambaNova (no card while
// no payment method linked, 20 RPD/model, preview models). Cerebras now
// needs a payment method for its $5 trial and Mistral's free API tier is
// gone, so those two only run if a key is explicitly configured.
// NOTE: no no-key endpoint is used. Pollinations' anonymous tier was tested
// 2026-12-29 and returned 402 (shared per-IP/network daily limit already
// exhausted, 1 req/45s, best-effort legacy API, unclear data routing) —
// not reliable or privacy-acceptable for patient chat. A free Groq or
// OpenRouter key is the dependable path.
function providers(): Provider[] {
  const list: Provider[] = [];
  const env = process.env;
  if (env.GEMINI_API_KEY) {
    // Current Gemini models only (2.x returns 404/deprecated, observed live;
    // a stale deprecated AI_MODEL in env is ignored rather than wasted).
    const envModel = env.AI_MODEL;
    const primary = envModel && !/^gemini-[12]\./.test(envModel) ? envModel : "gemini-3.8-flash";
    list.push({
      name: "gemini", key: env.GEMINI_API_KEY,
      base: "https://generativelanguage.googleapis.com/v1beta/openai",
      models: [...new Set([primary, "gemini-3.7-flash", "gemini-3.8-flash-lite"])],
    });
  }
  if (env.GROQ_API_KEY)
    list.push({ name: "groq", key: env.GROQ_API_KEY, base: "https://api.groq.com/openai/v1",
      models: [...new Set([env.GROQ_MODEL || "openai/gpt-oss-120b", "qwen/qwen3.8-27b"])] });
  if (env.OPENROUTER_API_KEY)
    list.push({ name: "openrouter", key: env.OPENROUTER_API_KEY, base: "https://openrouter.ai/api/v1",
      models: [...new Set([env.OPENROUTER_MODEL || "openrouter/free", "google/gemma-4-31b-it:free"])] });
  if (env.SAMBANOVA_API_KEY)
    list.push({ name: "sambanova", key: env.SAMBANOVA_API_KEY, base: "https://api.sambanova.ai/v1",
      models: [...new Set([env.SAMBANOVA_MODEL || "gpt-oss-120b", "gemma-4-31B-it"])] });
  if (env.CEREBRAS_API_KEY)
    list.push({ name: "cerebras", key: env.CEREBRAS_API_KEY, base: "https://api.cerebras.ai/v1",
      models: [env.CEREBRAS_MODEL || "gpt-oss-120b"] });
  if (env.MISTRAL_API_KEY)
    list.push({ name: "mistral", key: env.MISTRAL_API_KEY, base: "https://api.mistral.ai/v1",
      models: [env.MISTRAL_MODEL || "mistral-small-latest"] });
  if (env.OPENAI_API_KEY)
    list.push({ name: "openai", key: env.OPENAI_API_KEY, base: env.AI_BASE_URL || "https://api.openai.com/v1",
      models: [env.OPENAI_MODEL || "gpt-4o-mini"] });
  return list;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function llmReply(c: Ctx, sid: string, text: string): Promise<string | null> {
  const chain = providers();
  if (!chain.length) return null;
  const history = await prisma.chatMessage.findMany({
    where: { sessionId: sid }, orderBy: { id: "desc" }, take: 10,
  }).catch(() => []);
  const msgs = history.reverse().map((m: any) => ({
    role: m.role === "assistant" ? "assistant" : "user", content: m.content,
  }));
  const system = `إنت مساعد استقبال ${clinic.name} ${clinic.tagline}. رد بالعامية المصرية الطبيعية، قصير ودافي، سطرين تلاتة بالكتير، من غير فصحى ومن غير كلام إعلاني.
القواعد: جاوب فقط من المعلومات اللي تحت. متخترعش أسعار ولا مواعيد ولا خصومات ولا تأمين. لو المعلومة مش موجودة، قول بصراحة إنك مش متأكد وإن فريق العيادة يأكدها على ${clinic.phoneDisplay}. متقدمش نصيحة طبية أبدًا؛ حوّل أي أعراض لحجز كشف. الحجز بيتم من الشات نفسه، فلو العميل عايز يحجز قوله يكتب «عايز أحجز» وهنمشي خطوة خطوة. لو السؤال بره العيادة، رد بلطف وارجع لخدمات العيادة.

${contextText(c)}`;
  const realPrices = new Set(c.services.map((s: Service) => s.priceEgp));

  // Attempt queue: Gemini primary + routed fallback first (503s under load,
  // observed live), then each other provider's primary model, then the
  // remaining fallback models. ~20s total budget, max 7 attempts.
  type Attempt = { p: Provider; model: string };
  const queue: Attempt[] = [];
  const gemini = chain.find((x) => x.name === "gemini");
  if (gemini) queue.push({ p: gemini, model: gemini.models[0] }, ...(gemini.models[1] ? [{ p: gemini, model: gemini.models[1] }] : []));
  for (const p of chain) if (p !== gemini) queue.push({ p, model: p.models[0] });
  for (const p of chain) for (const model of p.models.slice(p === gemini ? 2 : 1)) queue.push({ p, model });
  // Single-model providers still get retries on 429/503/timeout.
  for (const p of chain) if (p.models.length === 1) queue.push({ p, model: p.models[0] }, { p, model: p.models[0] });

  const MAX_ATTEMPTS = 7;
  const deadline = Date.now() + 20_000;
  const dead = new Set<string>(); // providers with a bad key: skip their other models
  let attempt = 0;
  for (let qi = 0; qi < queue.length; qi++) {
    const { p, model } = queue[qi];
    if (attempt >= MAX_ATTEMPTS || dead.has(p.name)) continue;
    const remaining = deadline - Date.now();
    if (remaining <= 500) break;
    attempt++;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), Math.min(8_000, remaining));
    let retryAfterMs: number | undefined;
    let sameProviderNext = false;
    try {
      const res = await fetch(`${p.base}/chat/completions`, {
        method: "POST", signal: ctrl.signal,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${p.key}` },
        body: JSON.stringify({
          model, temperature: 0.4, max_tokens: 350,
          messages: [{ role: "system", content: system }, ...msgs, { role: "user", content: text }],
        }),
      });
      clearTimeout(timer);
      if (!res.ok) {
        console.error(`[ai] LLM attempt ${attempt} provider=${p.name} model=${model} HTTP ${res.status}`);
        const ra = Number(res.headers.get("retry-after"));
        if (Number.isFinite(ra) && ra > 0) retryAfterMs = ra * 1000;
        // 429/503/404: try next model/provider. Other 4xx = bad key/config
        // for this provider: skip its remaining models, try other providers.
        if (!(res.status === 429 || res.status === 503 || res.status === 404)) dead.add(p.name);
      } else {
        const data = await res.json().catch(() => null);
        const reply = data?.choices?.[0]?.message?.content?.trim();
        if (reply) {
          // Guard: discard any reply quoting a price that is not a real clinic price.
          const quoted = [...reply.replace(/[٠-٩]/g, (d: string) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
            .matchAll(/([\d,]{2,})\s*جنيه/g)].map((m) => Number(m[1].replace(/,/g, "")));
          if (quoted.some((q) => !realPrices.has(q))) {
            console.error(`[ai] LLM attempt ${attempt} provider=${p.name} model=${model} discarded: invented price`);
          } else {
            console.log(`[ai] LLM attempt ${attempt} provider=${p.name} model=${model} HTTP 200`);
            return reply;
          }
        } else {
          console.error(`[ai] LLM attempt ${attempt} provider=${p.name} model=${model} empty reply`);
        }
      }
    } catch (e) {
      clearTimeout(timer);
      // Timeout (AbortError) and network errors: next model/provider.
      console.error(`[ai] LLM attempt ${attempt} provider=${p.name} model=${model} error=${(e as Error)?.name || "unknown"}`);
    }
    const next = queue.slice(qi + 1).find((q) => !dead.has(q.p.name));
    sameProviderNext = next?.p === p;
    if (next && attempt < MAX_ATTEMPTS) {
      // Short pause when switching providers; exponential backoff (honouring
      // Retry-After, capped) when retrying the same provider.
      const backoff = sameProviderNext
        ? Math.min(retryAfterMs ?? 700 * 2 ** (attempt - 1), 4_000) + Math.random() * 300
        : 250;
      if (Date.now() + backoff >= deadline) break;
      await sleep(backoff);
    }
  }
  return null;
}

function warmFallback(st: State, raw = ""): AssistantResult {
  const t = norm(raw);
  if (has(t, "قلقان", "قلق", "خايف", "بخاف", "متوتر", "توتر", "بنام", "النوم", "مأجل", "ماجل"))
    return {
      reply: `حقك تقلق، ناس كتير بتتوتر من دكتور الأسنان وده طبيعي جدًا. عندنا بنبدأ بكشف هادي من غير أي إجراء، والدكتور بيشرح لك كل خطوة قبل ما يعملها، وتقدر توقفه في أي لحظة. تحب أحجز لك كشف تعارف بسيط الأول؟`,
      quickReplies: ["أيوه احجز كشف", "بكام الكشف؟"],
    };
  if (has(t, "وجع", "بيوجع", "ورم", "نزيف", "حساسيه", "حساسه", "بتحسس", "تحسس", "خراج", "بينزف"))
    return {
      reply: `ألف سلامة عليك. أنا مقدرش أشخّص أو أوصف علاج من الشات، ده لازم الدكتور يشوفك بنفسه. لو الوجع شديد أو فيه ورم، كلمنا على ${clinic.phoneDisplay} وهنحاول نلاقي لك أقرب معاد النهاردة. تحب أحجز لك كشف؟`,
      quickReplies: ["أيوه احجز كشف", "العنوان فين؟"],
    };
  return {
    reply: `معلش، دي مش عندي معلومة مؤكدة عنها فمش عايز أفتي عليك. أقدر أساعدك في الأسعار والمواعيد والحجز، أو كلم فريق العيادة على ${clinic.phoneDisplay} وهيردوا عليك. تحب أحجز لك ولا تعرف سعر خدمة؟`,
    quickReplies: QUICK.main,
  };
}

export async function assistantReply(text: string, source = "web", sessionId = "anon"): Promise<AssistantResult> {
  const c = await clinicContext();
  const st = await loadState(sessionId);
  let result = await engine(c, st, text, source);
  if (result) result.mode = "scripted";
  if (!result) {
    const llm = await llmReply(c, sessionId, text);
    result = llm ? { reply: llm, quickReplies: QUICK.main, mode: "llm" } : { ...warmFallback(st, text), mode: "fallback" };
  }
  await saveState(sessionId, st);
  return result;
}
