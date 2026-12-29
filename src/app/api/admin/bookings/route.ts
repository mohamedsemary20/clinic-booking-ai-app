import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";

export async function GET() {
  if (!(await requireAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const bookings = await prisma.booking.findMany({
    orderBy: [{ date: "desc" }, { time: "asc" }], take: 200,
    include: { service: true, doctor: true },
  });
  return NextResponse.json({ bookings });
}

export async function PATCH(req: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id, status } = await req.json().catch(() => ({}));
  if (!id || !["pending", "confirmed", "cancelled", "completed"].includes(status))
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  const cur = await prisma.booking.findUnique({ where: { id } });
  if (!cur) return NextResponse.json({ error: "not found" }, { status: 404 });
  // Cancelling frees the slot: move time to a tombstone value so the
  // unique (doctor,date,time) constraint no longer blocks rebooking.
  const time = status === "cancelled" && !cur.time.startsWith("x") ? `x${cur.time}-${cur.id}` : cur.time;
  const booking = await prisma.booking.update({ where: { id }, data: { status, time } });
  return NextResponse.json({ booking });
}
