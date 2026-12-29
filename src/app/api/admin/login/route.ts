import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { verifyPassword, createSession, COOKIE } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const { email, password } = await req.json().catch(() => ({}));
  const user = email ? await prisma.adminUser.findUnique({ where: { email } }) : null;
  if (!user || !verifyPassword(password || "", user.passwordHash))
    return NextResponse.json({ error: "بيانات الدخول غير صحيحة" }, { status: 401 });
  const res = NextResponse.json({ ok: true, name: user.name });
  res.cookies.set(COOKIE, await createSession(user as any), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 7 * 24 * 3600 });
  return res;
}
