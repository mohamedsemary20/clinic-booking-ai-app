import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { assistantReply } from "@/lib/ai";

export async function POST(req: NextRequest) {
  const { message, sessionId } = await req.json().catch(() => ({}));
  if (!message?.trim()) return NextResponse.json({ error: "message required" }, { status: 400 });
  const sid = sessionId || "anon";
  const { reply, quickReplies, mode } = await assistantReply(message.trim(), "web", sid);
  await prisma.chatMessage.createMany({
    data: [
      { sessionId: sid, role: "user", content: message.trim(), channel: "web" },
      { sessionId: sid, role: "assistant", content: reply, channel: "web" },
    ],
  });
  return NextResponse.json({ reply, quickReplies, mode });
}
