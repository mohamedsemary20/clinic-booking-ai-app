import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
export async function GET() { return NextResponse.json({ items: await prisma.workingHour.findMany({ orderBy: { dayOfWeek: "asc" } }) }); }
export async function PATCH(req: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const b = await req.json();
  return NextResponse.json({ item: await prisma.workingHour.update({ where: { dayOfWeek: b.dayOfWeek }, data: { openTime: b.openTime, closeTime: b.closeTime, closed: b.closed } }) });
}
