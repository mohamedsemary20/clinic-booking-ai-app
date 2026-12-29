import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { availableSlots } from "@/lib/slots";

// Sources: web (website form), ai-chat (chatbot), whatsapp, manual (dashboard)
export async function GET(req: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const q = req.nextUrl.searchParams;
  const where: Record<string, any> = {};
  if (q.get("source")) where.source = q.get("source");
  if (q.get("status")) where.status = q.get("status");
  if (q.get("date")) where.date = q.get("date");
  let bookings = await prisma.booking.findMany({
    where, orderBy: [{ date: "desc" }, { time: "asc" }], take: 300,
    include: { service: true, doctor: true },
  });
  const search = (q.get("search") || "").trim();
  if (search) bookings = bookings.filter((b: any) =>
    b.patientName.includes(search) || b.phone.includes(search.replace(/\s/g, "")));
  return NextResponse.json({ bookings });
}

// Manual booking added from the dashboard (walk-in / phone call).
export async function POST(req: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const b = await req.json().catch(() => null);
  if (!b?.serviceId || !b?.doctorId || !b?.patientName?.trim() ||
      !/^01[0125]\d{8}$/.test(b.phone || "") || !b.date || !b.time)
    return NextResponse.json({ error: "بيانات ناقصة أو رقم موبايل غير صحيح" }, { status: 400 });
  const { closed, slots } = await availableSlots(b.date, Number(b.doctorId));
  if (closed) return NextResponse.json({ error: "العيادة إجازة في هذا اليوم" }, { status: 409 });
  if (!slots.includes(b.time)) return NextResponse.json({ error: "هذا الموعد غير متاح أو محجوز" }, { status: 409 });
  try {
    const booking = await prisma.booking.create({
      data: {
        serviceId: Number(b.serviceId), doctorId: Number(b.doctorId),
        patientName: b.patientName.trim(), phone: b.phone, date: b.date, time: b.time,
        source: "manual", status: b.status === "pending" ? "pending" : "confirmed",
        notes: b.notes?.trim() || null,
      },
      include: { service: true, doctor: true },
    });
    return NextResponse.json({ booking }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "هذا الموعد تم حجزه للتو، اختر موعدًا آخر" }, { status: 409 });
  }
}

export async function PATCH(req: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id, status, notes } = await req.json().catch(() => ({}));
  const cur = id ? await prisma.booking.findUnique({ where: { id } }) : null;
  if (!cur) return NextResponse.json({ error: "not found" }, { status: 404 });
  const data: Record<string, any> = {};
  if (status !== undefined) {
    if (!["pending", "confirmed", "cancelled", "completed"].includes(status))
      return NextResponse.json({ error: "bad request" }, { status: 400 });
    data.status = status;
    // Cancelling frees the slot: tombstone time so unique constraint frees it.
    if (status === "cancelled" && !cur.time.startsWith("x")) data.time = `x${cur.time}-${cur.id}`;
  }
  if (notes !== undefined) data.notes = notes?.trim() || null;
  const booking = await prisma.booking.update({ where: { id }, data });
  return NextResponse.json({ booking });
}
