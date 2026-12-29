import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { cairoNow } from "@/lib/slots";
export async function GET() {
  if (!(await requireAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const today = cairoNow().date;
  const [todayCount, pending, confirmed, total, chats, chatbotBookings, manualBookings, webBookings, whatsappBookings] = await Promise.all([
    prisma.booking.count({ where: { date: today, status: { not: "cancelled" } } }),
    prisma.booking.count({ where: { status: "pending" } }),
    prisma.booking.count({ where: { status: "confirmed" } }),
    prisma.booking.count({ where: { status: { not: "cancelled" } } }),
    prisma.chatMessage.count({ where: { role: "user" } }),
    prisma.booking.count({ where: { source: "ai-chat", status: { not: "cancelled" } } }),
    prisma.booking.count({ where: { source: "manual", status: { not: "cancelled" } } }),
    prisma.booking.count({ where: { source: "web", status: { not: "cancelled" } } }),
    prisma.booking.count({ where: { source: "whatsapp", status: { not: "cancelled" } } }),
  ]);
  return NextResponse.json({ todayCount, pending, confirmed, total, chats, chatbotBookings, manualBookings, webBookings, whatsappBookings, today });
}
