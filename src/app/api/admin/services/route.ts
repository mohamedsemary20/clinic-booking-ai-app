import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
export async function GET() { return NextResponse.json({ items: await prisma.service.findMany({ orderBy: { id: "asc" } }) }); }
export async function POST(req: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const b = await req.json();
  return NextResponse.json({ item: await prisma.service.create({ data: { name: b.name, description: b.description || "", priceEgp: Number(b.priceEgp), durationMin: Number(b.durationMin || 30) } }) }, { status: 201 });
}
export async function PATCH(req: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const b = await req.json();
  return NextResponse.json({ item: await prisma.service.update({ where: { id: b.id }, data: { name: b.name, description: b.description, priceEgp: Number(b.priceEgp), durationMin: Number(b.durationMin), active: b.active } }) });
}
