import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
export async function GET() { return NextResponse.json({ items: await prisma.doctor.findMany({ orderBy: { id: "asc" } }) }); }
export async function POST(req: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const b = await req.json();
  return NextResponse.json({ item: await prisma.doctor.create({ data: { name: b.name, title: b.title || "", specialty: b.specialty || "", bio: b.bio || "" } }) }, { status: 201 });
}
export async function PATCH(req: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const b = await req.json();
  return NextResponse.json({ item: await prisma.doctor.update({ where: { id: b.id }, data: { name: b.name, title: b.title, specialty: b.specialty, bio: b.bio, active: b.active } }) });
}
