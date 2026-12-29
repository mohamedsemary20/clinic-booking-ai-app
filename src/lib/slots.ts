import { prisma } from "./db";

// Slot generation: hourly slots inside working hours, minus booked ones.
export async function availableSlots(dateStr: string, doctorId: number) {
  const date = new Date(dateStr + "T12:00:00");
  const wh = await prisma.workingHour.findUnique({ where: { dayOfWeek: date.getDay() } });
  if (!wh || wh.closed) return { closed: true, slots: [] as string[] };
  const [oh] = wh.openTime.split(":").map(Number);
  const [ch] = wh.closeTime.split(":").map(Number);
  const booked = await prisma.booking.findMany({
    where: { doctorId, date: dateStr, status: { not: "cancelled" } },
    select: { time: true },
  });
  const taken = new Set(booked.map((b) => b.time));
  const slots: string[] = [];
  for (let h = oh; h < ch; h++) {
    const t = `${String(h).padStart(2, "0")}:00`;
    if (!taken.has(t)) slots.push(t);
  }
  return { closed: false, slots };
}

export function nextDays(count: number) {
  const out: { date: string; dayOfWeek: number }[] = [];
  const d = new Date();
  for (let i = 0; i < count; i++) {
    const cur = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i);
    const iso = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, "0")}-${String(cur.getDate()).padStart(2, "0")}`;
    out.push({ date: iso, dayOfWeek: cur.getDay() });
  }
  return out;
}
