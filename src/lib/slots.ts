import { prisma } from "./db";

// All clinic dates/times are Africa/Cairo, regardless of server timezone
// (Vercel runs UTC — using server-local dates booked people on wrong days).
export function cairoNow() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(new Date());
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value || 0);
  const date = `${get("year")}-${String(get("month")).padStart(2, "0")}-${String(get("day")).padStart(2, "0")}`;
  return { date, hour: get("hour") % 24, minute: get("minute") };
}

export function addDays(dateStr: string, days: number) {
  const d = new Date(dateStr + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function dayOfWeekOf(dateStr: string) {
  return new Date(dateStr + "T12:00:00Z").getUTCDay();
}

// Slot generation: hourly slots inside working hours, minus booked ones,
// minus slots already past today (Cairo time).
export async function availableSlots(dateStr: string, doctorId: number) {
  const wh = await prisma.workingHour.findUnique({ where: { dayOfWeek: dayOfWeekOf(dateStr) } });
  if (!wh || wh.closed) return { closed: true, slots: [] as string[] };
  const [oh] = wh.openTime.split(":").map(Number);
  const [ch] = wh.closeTime.split(":").map(Number);
  const booked = await prisma.booking.findMany({
    where: { doctorId, date: dateStr, status: { not: "cancelled" } },
    select: { time: true },
  });
  const taken = new Set(booked.map((b: any) => b.time));
  const now = cairoNow();
  const slots: string[] = [];
  for (let h = oh; h < ch; h++) {
    const t = `${String(h).padStart(2, "0")}:00`;
    if (taken.has(t)) continue;
    if (dateStr === now.date && h <= now.hour) continue;
    if (dateStr < now.date) continue;
    slots.push(t);
  }
  return { closed: false, slots };
}

export function nextDays(count: number) {
  const today = cairoNow().date;
  return Array.from({ length: count }, (_, i) => {
    const date = addDays(today, i);
    return { date, dayOfWeek: dayOfWeekOf(date) };
  });
}
