import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
export async function GET() {
  if (!(await requireAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const today = new Date().toISOString().slice(0, 10);
  const [todayCount, pending, total, chats] = await Promise.all([
    prisma.booking.count({ where: { date: today, status: { not: "cancelled" } } }),
    prisma.booking.count({ where: { status: "pending" } }),
    prisma.booking.count({ where: { status: { not: "cancelled" } } }),
    prisma.chatMessage.count({ where: { role: "user" } }),
  ]);
  return NextResponse.json({ todayCount, pending, total, chats });
}
