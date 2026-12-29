"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

const statusAr: Record<string, string> = { pending: "قيد التأكيد", confirmed: "مؤكد", cancelled: "ملغي", completed: "تمت الزيارة" };
const sourceAr: Record<string, string> = { web: "الموقع", "ai-chat": "الشات بوت", whatsapp: "واتساب", manual: "يدوي (اللوحة)" };
const sourceBadge: Record<string, string> = { web: "bg-sky-100 text-sky-800", "ai-chat": "bg-emerald-100 text-emerald-800", whatsapp: "bg-green-100 text-green-800", manual: "bg-amber-100 text-amber-800" };
const statusBadge: Record<string, string> = { pending: "bg-amber-100 text-amber-800", confirmed: "bg-emerald-100 text-emerald-800", cancelled: "bg-red-100 text-red-700", completed: "bg-neutral-200 text-neutral-700" };
const fmtTime = (t: string) => { const h = Number(t.replace(/^x/, "").split("-")[0].split(":")[0]); return h === 12 ? "12 الضهر" : h < 12 ? `${h} الصبح` : h < 17 ? `${h - 12} العصر` : `${h - 12} بالليل`; };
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
  const [fSource, setFSource] = useState(""); const [fStatus, setFStatus] = useState("");
  const [fDate, setFDate] = useState(""); const [search, setSearch] = useState("");
  const [detail, setDetail] = useState<any>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState<any>({ serviceId: "", doctorId: "", date: "", time: "", patientName: "", phone: "", notes: "", status: "confirmed" });
  const [slots, setSlots] = useState<string[]>([]); const [closedDay, setClosedDay] = useState(false);
  const [formErr, setFormErr] = useState(""); const [formOk, setFormOk] = useState("");

  const load = useCallback(async () => {
    const r = await fetch("/api/admin/stats");
    if (r.status === 401) { router.push("/admin/login"); return; }
    setStats(await r.json());
    const qs = new URLSearchParams();
    if (fSource) qs.set("source", fSource); if (fStatus) qs.set("status", fStatus);
    if (fDate) qs.set("date", fDate); if (search) qs.set("search", search);
    setBookings((await (await fetch(`/api/admin/bookings?${qs}`)).json()).bookings || []);
    setServices((await (await fetch("/api/admin/services")).json()).items);
    setDoctors((await (await fetch("/api/admin/doctors")).json()).items);
    setHours((await (await fetch("/api/admin/hours")).json()).items);
    setKnowledge((await (await fetch("/api/admin/knowledge")).json()).items || []);
  }, [router, fSource, fStatus, fDate, search]);
  useEffect(() => { const t = setTimeout(load, search ? 350 : 0); return () => clearTimeout(t); }, [load, search]);
  useEffect(() => {
    if (!form.date || !form.doctorId) { setSlots([]); return; }
    fetch(`/api/bookings?date=${form.date}&doctorId=${form.doctorId}`).then(r => r.json())
      .then(d => { setSlots(d.slots || []); setClosedDay(!!d.closed); });
  }, [form.date, form.doctorId]);
  async function addBooking() {
    setFormErr(""); setFormOk("");
    const r = await fetch("/api/admin/bookings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { setFormErr(d.error || "حصل خطأ، جرّب تاني"); return; }
    setFormOk(`تمت إضافة حجز ${d.booking.patientName} بنجاح`);
    setForm({ serviceId: "", doctorId: "", date: "", time: "", patientName: "", phone: "", notes: "", status: "confirmed" });
    load();
  }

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
          {[["حجوزات اليوم", stats.todayCount], ["بانتظار التأكيد", stats.pending], ["مؤكدة", stats.confirmed], ["حجوزات الشات بوت", stats.chatbotBookings], ["حجوزات يدوية", stats.manualBookings], ["من الموقع", stats.webBookings], ["إجمالي الحجوزات", stats.total], ["أسئلة للمساعد", stats.chats]].map(([label, v]) => (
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
        <div className="mt-6">
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm font-medium">بحث بالاسم أو الموبايل
              <input className={input} placeholder="ابحث…" value={search} onChange={(e) => setSearch(e.target.value)} /></label>
            <label className="text-sm font-medium">المصدر
              <select className={input} value={fSource} onChange={(e) => setFSource(e.target.value)}>
                <option value="">كل المصادر</option>
                {Object.entries(sourceAr).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select></label>
            <label className="text-sm font-medium">الحالة
              <select className={input} value={fStatus} onChange={(e) => setFStatus(e.target.value)}>
                <option value="">كل الحالات</option>
                {Object.entries(statusAr).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select></label>
            <label className="text-sm font-medium">التاريخ
              <input className={input} type="date" value={fDate} onChange={(e) => setFDate(e.target.value)} /></label>
            <button className="rounded-lg border border-[#0e5a4d] px-4 py-2 font-semibold text-[#0e5a4d]"
              onClick={() => { setFDate(stats?.today || ""); }}>حجوزات النهارده</button>
            <button className="rounded-lg border border-neutral-300 px-4 py-2 font-semibold"
              onClick={() => { setFSource(""); setFStatus(""); setFDate(""); setSearch(""); }}>مسح الفلاتر</button>
            <button className="mr-auto rounded-xl bg-[#0e5a4d] px-5 py-2.5 font-bold text-white hover:bg-[#093f35]"
              onClick={() => setShowAdd(!showAdd)}>{showAdd ? "إغلاق" : "+ إضافة حجز يدوي"}</button>
          </div>

          {showAdd && (
            <div className="mt-5 rounded-2xl border-2 border-[#0e5a4d]/30 bg-[#f6f1e7] p-5">
              <h2 className="text-xl font-extrabold text-[#0e5a4d]">إضافة حجز من اللوحة</h2>
              <p className="text-sm text-neutral-500">للحجوزات اللي جاية بالتليفون أو من الاستقبال. المواعيد المعروضة هي المتاحة فعليًا.</p>
              <div className="mt-4 grid gap-3 md:grid-cols-3">
                <label className="text-sm font-medium">اسم المريض
                  <input className={`${input} bg-white`} value={form.patientName} onChange={(e) => setForm({ ...form, patientName: e.target.value })} /></label>
                <label className="text-sm font-medium">رقم الموبايل
                  <input className={`${input} bg-white`} dir="ltr" placeholder="01xxxxxxxxx" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
                <label className="text-sm font-medium">الخدمة
                  <select className={`${input} bg-white`} value={form.serviceId} onChange={(e) => setForm({ ...form, serviceId: e.target.value })}>
                    <option value="">اختر الخدمة</option>
                    {services.map((sv) => <option key={sv.id} value={sv.id}>{sv.name} — {sv.priceEgp} جنيه</option>)}
                  </select></label>
                <label className="text-sm font-medium">الطبيب
                  <select className={`${input} bg-white`} value={form.doctorId} onChange={(e) => setForm({ ...form, doctorId: e.target.value, time: "" })}>
                    <option value="">اختر الطبيب</option>
                    {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select></label>
                <label className="text-sm font-medium">اليوم
                  <input className={`${input} bg-white`} type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value, time: "" })} /></label>
                <label className="text-sm font-medium">الموعد المتاح
                  <select className={`${input} bg-white`} value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })}>
                    <option value="">{closedDay ? "العيادة إجازة في اليوم ده" : slots.length ? "اختر الموعد" : "اختر الطبيب واليوم الأول"}</option>
                    {slots.map((t) => <option key={t} value={t}>{fmtTime(t)}</option>)}
                  </select></label>
                <label className="text-sm font-medium">الحالة
                  <select className={`${input} bg-white`} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                    <option value="confirmed">مؤكد</option><option value="pending">قيد التأكيد</option>
                  </select></label>
                <label className="text-sm font-medium md:col-span-2">ملاحظات
                  <input className={`${input} bg-white`} placeholder="اختياري" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></label>
              </div>
              {formErr && <p className="mt-3 font-semibold text-red-600">{formErr}</p>}
              {formOk && <p className="mt-3 font-semibold text-emerald-700">{formOk}</p>}
              <button className="mt-4 rounded-xl bg-[#0e5a4d] px-6 py-3 font-bold text-white hover:bg-[#093f35]" onClick={addBooking}>حفظ الحجز</button>
            </div>
          )}

          <p className="mt-5 text-sm text-neutral-500">{bookings.length} حجز{fDate === stats?.today && fDate ? " النهارده" : ""}</p>
          <div className="mt-2 overflow-x-auto rounded-2xl border border-neutral-200">
            <table className="w-full min-w-[860px] text-right">
              <thead className="bg-[#f6f1e7]"><tr>{["المريض", "الموبايل", "الخدمة", "الطبيب", "الموعد", "المصدر", "الحالة", "إجراء"].map((h) => <th key={h} className="p-3">{h}</th>)}</tr></thead>
              <tbody>
                {bookings.map((b) => (
                  <tr key={b.id} className="cursor-pointer border-t border-neutral-100 hover:bg-[#f6f1e7]/60" onClick={() => setDetail(b)}>
                    <td className="p-3 font-medium">{b.patientName}</td>
                    <td className="p-3" dir="ltr">{b.phone}</td>
                    <td className="p-3">{b.service.name}</td>
                    <td className="p-3">{b.doctor.name}</td>
                    <td className="p-3">{b.date} — {fmtTime(b.time)}</td>
                    <td className="p-3"><span className={`rounded-full px-2.5 py-1 text-sm font-semibold ${sourceBadge[b.source] || "bg-neutral-100"}`}>{sourceAr[b.source] || b.source}</span></td>
                    <td className="p-3"><span className={`rounded-full px-2.5 py-1 text-sm font-semibold ${statusBadge[b.status]}`}>{statusAr[b.status]}</span></td>
                    <td className="p-3" onClick={(e) => e.stopPropagation()}>
                      <div className="flex gap-1.5">
                        {b.status === "pending" && <button className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white" onClick={() => patch("/api/admin/bookings", { id: b.id, status: "confirmed" })}>تأكيد</button>}
                        {b.status === "confirmed" && <button className="rounded-lg bg-neutral-700 px-3 py-1.5 text-sm font-semibold text-white" onClick={() => patch("/api/admin/bookings", { id: b.id, status: "completed" })}>تمت الزيارة</button>}
                        {b.status !== "cancelled" && b.status !== "completed" && <button className="rounded-lg border border-red-300 px-3 py-1.5 text-sm font-semibold text-red-600" onClick={() => patch("/api/admin/bookings", { id: b.id, status: "cancelled" })}>إلغاء</button>}
                      </div>
                    </td>
                  </tr>
                ))}
                {bookings.length === 0 && <tr><td colSpan={8} className="p-6 text-center text-neutral-500">لا توجد حجوزات مطابقة</td></tr>}
              </tbody>
            </table>
          </div>

          {detail && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setDetail(null)}>
              <div className="w-full max-w-md rounded-3xl bg-white p-7 shadow-2xl" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-start justify-between">
                  <h2 className="text-2xl font-extrabold">حجز رقم {detail.id}</h2>
                  <button className="text-neutral-400 hover:text-neutral-700" onClick={() => setDetail(null)}>✕</button>
                </div>
                <dl className="mt-5 space-y-3 text-[16px]">
                  <div className="flex justify-between"><dt className="text-neutral-500">المريض</dt><dd className="font-bold">{detail.patientName}</dd></div>
                  <div className="flex justify-between"><dt className="text-neutral-500">الموبايل</dt><dd dir="ltr" className="font-semibold">{detail.phone}</dd></div>
                  <div className="flex justify-between"><dt className="text-neutral-500">الخدمة</dt><dd className="font-semibold">{detail.service.name} ({detail.service.priceEgp} جنيه)</dd></div>
                  <div className="flex justify-between"><dt className="text-neutral-500">الطبيب</dt><dd className="font-semibold">{detail.doctor.name}</dd></div>
                  <div className="flex justify-between"><dt className="text-neutral-500">الموعد</dt><dd className="font-semibold">{detail.date} — {fmtTime(detail.time)}</dd></div>
                  <div className="flex justify-between"><dt className="text-neutral-500">المصدر</dt><dd><span className={`rounded-full px-2.5 py-1 text-sm font-semibold ${sourceBadge[detail.source] || "bg-neutral-100"}`}>{sourceAr[detail.source] || detail.source}</span></dd></div>
                  <div className="flex justify-between"><dt className="text-neutral-500">الحالة</dt><dd><span className={`rounded-full px-2.5 py-1 text-sm font-semibold ${statusBadge[detail.status]}`}>{statusAr[detail.status]}</span></dd></div>
                  {detail.notes && <div className="flex justify-between gap-4"><dt className="text-neutral-500">ملاحظات</dt><dd className="text-left font-medium">{detail.notes}</dd></div>}
                </dl>
                <div className="mt-6 flex gap-2">
                  <a href={`https://wa.me/2${detail.phone}`} target="_blank" className="flex-1 rounded-xl bg-[#0e5a4d] py-3 text-center font-bold text-white">واتساب المريض</a>
                  <a href={`tel:${detail.phone}`} className="flex-1 rounded-xl border-2 border-[#0e5a4d] py-3 text-center font-bold text-[#0e5a4d]">اتصال</a>
                </div>
              </div>
            </div>
          )}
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
