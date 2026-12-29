"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

const statusAr: Record<string, string> = { pending: "قيد التأكيد", confirmed: "مؤكد", cancelled: "ملغي", completed: "تمت الزيارة" };
const dayNames = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const input = "rounded-lg border border-neutral-300 px-3 py-2 w-full";

export default function Admin() {
  const router = useRouter();
  const [tab, setTab] = useState("bookings");
  const [stats, setStats] = useState<any>(null);
  const [bookings, setBookings] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [hours, setHours] = useState<any[]>([]);
  const [knowledge, setKnowledge] = useState<any[]>([]);
  const [newK, setNewK] = useState({ title: "", content: "", category: "faq" });

  const load = useCallback(async () => {
    const r = await fetch("/api/admin/stats");
    if (r.status === 401) { router.push("/admin/login"); return; }
    setStats(await r.json());
    setBookings((await (await fetch("/api/admin/bookings")).json()).bookings);
    setServices((await (await fetch("/api/admin/services")).json()).items);
    setDoctors((await (await fetch("/api/admin/doctors")).json()).items);
    setHours((await (await fetch("/api/admin/hours")).json()).items);
    setKnowledge((await (await fetch("/api/admin/knowledge")).json()).items || []);
  }, [router]);
  useEffect(() => { load(); }, [load]);

  async function patch(url: string, body: any) {
    await fetch(url, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    load();
  }

  const tabs = [["bookings", "الحجوزات"], ["services", "الخدمات والأسعار"], ["doctors", "الأطباء"], ["hours", "مواعيد العمل"], ["knowledge", "قاعدة معرفة المساعد"]];

  return (
    <main className="mx-auto max-w-6xl px-5 py-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-extrabold text-[#0e5a4d]">لوحة إدارة عيادة نور</h1>
        <Link href="/" className="font-semibold text-[#0e5a4d]">عرض الموقع ←</Link>
      </div>

      {stats && (
        <div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-4">
          {[["حجوزات اليوم", stats.todayCount], ["بانتظار التأكيد", stats.pending], ["إجمالي الحجوزات", stats.total], ["أسئلة للمساعد", stats.chats]].map(([label, v]) => (
            <div key={label as string} className="rounded-2xl bg-[#f6f1e7] p-6">
              <p className="text-3xl font-extrabold text-[#0e5a4d]">{v as number}</p>
              <p className="text-neutral-600">{label as string}</p>
            </div>
          ))}
        </div>
      )}

      <div className="mt-10 flex flex-wrap gap-2">
        {tabs.map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)}
            className={`rounded-xl px-4 py-2 font-semibold ${tab === id ? "bg-[#0e5a4d] text-white" : "border border-neutral-300"}`}>{label}</button>
        ))}
      </div>

      {tab === "bookings" && (
        <div className="mt-6 overflow-x-auto rounded-2xl border border-neutral-200">
          <table className="w-full min-w-[760px] text-right">
            <thead className="bg-[#f6f1e7]"><tr>{["المريض", "الموبايل", "الخدمة", "الطبيب", "الموعد", "المصدر", "الحالة", "إجراء"].map((h) => <th key={h} className="p-3">{h}</th>)}</tr></thead>
            <tbody>
              {bookings.map((b) => (
                <tr key={b.id} className="border-t border-neutral-100">
                  <td className="p-3 font-medium">{b.patientName}</td>
                  <td className="p-3" dir="ltr">{b.phone}</td>
                  <td className="p-3">{b.service.name}</td>
                  <td className="p-3">{b.doctor.name}</td>
                  <td className="p-3">{b.date} — {b.time.replace(/^x/, "").split("-")[0]}</td>
                  <td className="p-3">{b.source === "web" ? "الموقع" : b.source === "whatsapp" ? "واتساب" : "المساعد"}</td>
                  <td className="p-3 font-semibold">{statusAr[b.status]}</td>
                  <td className="p-3">
                    <select value={b.status} onChange={(e) => patch("/api/admin/bookings", { id: b.id, status: e.target.value })} className="rounded-lg border border-neutral-300 px-2 py-1">
                      {Object.entries(statusAr).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
              {bookings.length === 0 && <tr><td colSpan={8} className="p-6 text-center text-neutral-500">لا توجد حجوزات بعد</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {tab === "services" && (
        <div className="mt-6 space-y-3">
          {services.map((s) => (
            <div key={s.id} className="grid gap-3 rounded-2xl border border-neutral-200 p-4 md:grid-cols-[2fr_1fr_1fr_auto] md:items-end">
              <label>الخدمة<input className={input} defaultValue={s.name} id={`sn-${s.id}`} /></label>
              <label>السعر (جنيه)<input className={input} type="number" defaultValue={s.priceEgp} id={`sp-${s.id}`} /></label>
              <label>المدة (دقيقة)<input className={input} type="number" defaultValue={s.durationMin} id={`sd-${s.id}`} /></label>
              <button className="rounded-lg bg-[#0e5a4d] px-4 py-2 font-semibold text-white"
                onClick={() => patch("/api/admin/services", { id: s.id, name: (document.getElementById(`sn-${s.id}`) as HTMLInputElement).value, description: s.description, priceEgp: (document.getElementById(`sp-${s.id}`) as HTMLInputElement).value, durationMin: (document.getElementById(`sd-${s.id}`) as HTMLInputElement).value, active: s.active })}>
                حفظ
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === "doctors" && (
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {doctors.map((d) => (
            <div key={d.id} className="rounded-2xl border border-neutral-200 p-5">
              <p className="text-lg font-bold">{d.name}</p>
              <p className="text-[#0e5a4d]">{d.title}</p>
              <p className="mt-2 leading-7 text-neutral-600">{d.bio}</p>
            </div>
          ))}
        </div>
      )}

      {tab === "hours" && (
        <div className="mt-6 space-y-3">
          {hours.map((h) => (
            <div key={h.id} className="grid items-end gap-3 rounded-2xl border border-neutral-200 p-4 md:grid-cols-[1fr_1fr_1fr_auto_auto]">
              <p className="font-bold">{dayNames[h.dayOfWeek]}</p>
              <label>من<input className={input} type="time" defaultValue={h.openTime} id={`ho-${h.dayOfWeek}`} /></label>
              <label>إلى<input className={input} type="time" defaultValue={h.closeTime} id={`hc-${h.dayOfWeek}`} /></label>
              <label className="flex items-center gap-2"><input type="checkbox" defaultChecked={h.closed} id={`hx-${h.dayOfWeek}`} /> إجازة</label>
              <button className="rounded-lg bg-[#0e5a4d] px-4 py-2 font-semibold text-white"
                onClick={() => patch("/api/admin/hours", { dayOfWeek: h.dayOfWeek, openTime: (document.getElementById(`ho-${h.dayOfWeek}`) as HTMLInputElement).value, closeTime: (document.getElementById(`hc-${h.dayOfWeek}`) as HTMLInputElement).value, closed: (document.getElementById(`hx-${h.dayOfWeek}`) as HTMLInputElement).checked })}>
                حفظ
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === "knowledge" && (
        <div className="mt-6 space-y-4">
          <p className="text-neutral-500">هذه المعلومات هي ما يرد به المساعد الذكي على المرضى. عدّلها وسيتحدث رده فورًا.</p>
          {knowledge.map((k) => (
            <div key={k.id} className="rounded-2xl border border-neutral-200 p-4">
              <input className={`${input} font-bold`} defaultValue={k.title} id={`kt-${k.id}`} />
              <textarea className={`${input} mt-2`} rows={2} defaultValue={k.content} id={`kc-${k.id}`} />
              <button className="mt-2 rounded-lg bg-[#0e5a4d] px-4 py-2 font-semibold text-white"
                onClick={() => patch("/api/admin/knowledge", { id: k.id, title: (document.getElementById(`kt-${k.id}`) as HTMLInputElement).value, content: (document.getElementById(`kc-${k.id}`) as HTMLTextAreaElement).value, category: k.category, active: k.active })}>
                حفظ
              </button>
            </div>
          ))}
          <div className="rounded-2xl bg-[#f6f1e7] p-4">
            <p className="font-bold">إضافة معلومة جديدة</p>
            <input className={`${input} mt-2 bg-white`} placeholder="العنوان" value={newK.title} onChange={(e) => setNewK({ ...newK, title: e.target.value })} />
            <textarea className={`${input} mt-2 bg-white`} rows={2} placeholder="المحتوى الذي سيرد به المساعد" value={newK.content} onChange={(e) => setNewK({ ...newK, content: e.target.value })} />
            <button className="mt-2 rounded-lg bg-[#0e5a4d] px-4 py-2 font-semibold text-white"
              onClick={async () => { await fetch("/api/admin/knowledge", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(newK) }); setNewK({ title: "", content: "", category: "faq" }); load(); }}>
              إضافة
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
