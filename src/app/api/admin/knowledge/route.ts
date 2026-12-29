import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
export async function GET() {
  if (!(await requireAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json({ items: await prisma.knowledgeEntry.findMany({ orderBy: { id: "asc" } }) });
}
export async function POST(req: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const b = await req.json();
  return NextResponse.json({ item: await prisma.knowledgeEntry.create({ data: { title: b.title, content: b.content, category: b.category || "faq" } }) }, { status: 201 });
}
export async function PATCH(req: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const b = await req.json();
  return NextResponse.json({ item: await prisma.knowledgeEntry.update({ where: { id: b.id }, data: { title: b.title, content: b.content, category: b.category, active: b.active } }) });
}
export async function DELETE(req: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const id = Number(req.nextUrl.searchParams.get("id"));
  await prisma.knowledgeEntry.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
