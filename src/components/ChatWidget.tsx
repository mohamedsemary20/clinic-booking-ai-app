"use client";
import { useEffect, useRef, useState } from "react";

type Msg = { role: "user" | "assistant"; content: string };
const initialQuick = ["عايز أحجز", "الأسعار", "مواعيدكم إيه؟", "العنوان فين؟"];

export default function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([
    { role: "assistant", content: "أهلًا بيك في عيادة نور 👋 أقدر أقولك الأسعار والمواعيد وأحجز لك معاد على طول. تحب إيه؟" },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [quick, setQuick] = useState<string[]>(initialQuick);
  const sid = useRef(Math.random().toString(36).slice(2));
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => { boxRef.current?.scrollTo({ top: 1e9 }); }, [msgs, open]);

  async function send(text: string) {
    const t = text.trim();
    if (!t || busy) return;
    setMsgs((m) => [...m, { role: "user", content: t }]);
    setInput(""); setBusy(true);
    try {
      const r = await fetch("/api/chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: t, sessionId: sid.current }),
      });
      const d = await r.json();
      setMsgs((m) => [...m, { role: "assistant", content: d.reply || "معلش حصلت مشكلة، جرّب تاني." }]);
      if (Array.isArray(d.quickReplies)) setQuick(d.quickReplies);
    } catch {
      setMsgs((m) => [...m, { role: "assistant", content: "معلش، الاتصال وقع. جرّب تاني أو كلمنا على 0100 123 4567." }]);
    } finally { setBusy(false); }
  }

  return (
    <>
      <button onClick={() => setOpen(!open)} aria-label="مساعد العيادة"
        className="fixed bottom-5 left-5 z-50 rounded-full bg-[#0e5a4d] px-5 py-3 font-semibold text-white shadow-lg hover:bg-[#093f35]">
        {open ? "إغلاق" : "اسأل واحجز"}
      </button>
      {open && (
        <div className="fixed bottom-20 left-5 z-50 flex h-[520px] w-[min(380px,calc(100vw-40px))] flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl">
          <div className="bg-[#0e5a4d] px-5 py-4 text-white">
            <p className="font-bold">مساعد عيادة نور</p>
            <p className="text-sm opacity-80">بيرد على طول وبيحجز لك من هنا</p>
          </div>
          <div ref={boxRef} className="flex-1 space-y-3 overflow-y-auto bg-[#f6f1e7] p-4">
            {msgs.map((m, i) => (
              <div key={i} className={m.role === "user" ? "text-left" : "text-right"}>
                <span className={`inline-block max-w-[85%] whitespace-pre-line rounded-2xl px-4 py-2 text-[15px] leading-7 ${m.role === "user" ? "bg-[#0e5a4d] text-white" : "bg-white shadow-sm"}`}>
                  {m.content}
                </span>
              </div>
            ))}
            {busy && <p className="text-sm text-neutral-500">بيكتب…</p>}
          </div>
          <div className="flex flex-wrap gap-2 border-t p-3">
            {quick.map((q) => (
              <button key={q} onClick={() => send(q)} className="rounded-full border border-[#0e5a4d]/30 px-3 py-1 text-sm text-[#0e5a4d] hover:bg-[#0e5a4d] hover:text-white">{q}</button>
            ))}
          </div>
          <form className="flex gap-2 border-t p-3" onSubmit={(e) => { e.preventDefault(); send(input); }}>
            <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="اكتب سؤالك…"
              className="flex-1 rounded-xl border border-neutral-300 px-3 py-2" />
            <button className="rounded-xl bg-[#0e5a4d] px-4 font-semibold text-white">إرسال</button>
          </form>
        </div>
      )}
    </>
  );
}
