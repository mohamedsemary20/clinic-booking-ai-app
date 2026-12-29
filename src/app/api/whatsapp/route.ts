import { NextRequest, NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { assistantReply } from "@/lib/ai";

// WhatsApp Cloud API webhook. Setup: Meta app -> WhatsApp -> webhook URL
// = https://<domain>/api/whatsapp, verify token = WHATSAPP_VERIFY_TOKEN,
// subscribe to "messages". See RESEARCH.md for full checklist.
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  if (p.get("hub.mode") === "subscribe" && p.get("hub.verify_token") === process.env.WHATSAPP_VERIFY_TOKEN)
    return new NextResponse(p.get("hub.challenge") || "", { status: 200 });
  return new NextResponse("Forbidden", { status: 403 });
}

export async function POST(req: NextRequest) {
  const raw = await req.text();
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (secret) {
    const sig = req.headers.get("x-hub-signature-256") || "";
    const expected = "sha256=" + createHmac("sha256", secret).update(raw).digest("hex");
    const a = Buffer.from(sig), b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b))
      return new NextResponse("Bad signature", { status: 401 });
  }
  const body = JSON.parse(raw || "{}");
  const msg = body?.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
  if (msg?.type === "text" && msg.from) {
    const { reply } = await assistantReply(msg.text.body, "whatsapp", `wa:${msg.from}`);
    const token = process.env.WHATSAPP_ACCESS_TOKEN;
    const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    if (token && phoneId) {
      await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ messaging_product: "whatsapp", to: msg.from, type: "text", text: { body: reply } }),
      }).catch(() => null);
    }
  }
  return NextResponse.json({ ok: true });
}
