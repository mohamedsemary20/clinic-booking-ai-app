import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { availableSlots } from "@/lib/slots";

export async function GET(req: NextRequest) {
  const date = req.nextUrl.searchParams.get("date");
  const doctorId = Number(req.nextUrl.searchParams.get("doctorId"));
  if (!date || !doctorId) return NextResponse.json({ error: "date & doctorId required" }, { status: 400 });
  return NextResponse.json(await availableSlots(date, doctorId));
}

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null);
  if (!b?.serviceId || !b?.doctorId || !b?.patientName || !/^01[0125]\d{8}$/.test(b.phone || "") || !b.date || !b.time)
    return NextResponse.json({ error: "بيانات ناقصة أو رقم موبايل غير صحيح" }, { status: 400 });
  const { closed, slots } = await availableSlots(b.date, b.doctorId);
  if (closed) return NextResponse.json({ error: "العيادة إجازة في هذا اليوم" }, { status: 409 });
  if (!slots.includes(b.time)) return NextResponse.json({ error: "هذا الموعد غير متاح" }, { status: 409 });
  try {
    const booking = await prisma.booking.create({
      data: { serviceId: b.serviceId, doctorId: b.doctorId, patientName: b.patientName, phone: b.phone, date: b.date, time: b.time, source: "web", notes: b.notes || null },
      include: { service: true, doctor: true },
    });
    return NextResponse.json({ booking }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "هذا الموعد تم حجزه للتو، اختر موعدًا آخر" }, { status: 409 });
  }
}
