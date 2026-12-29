"use client";
import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

type Service = { id: number; name: string; priceEgp: number; durationMin: number };
type Doctor = { id: number; name: string; title: string };
const dayNames = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

function BookInner() {
  const params = useSearchParams();
  const [services, setServices] = useState<Service[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [serviceId, setServiceId] = useState(Number(params.get("service")) || 0);
  const [doctorId, setDoctorId] = useState(0);
  const [date, setDate] = useState("");
  const [slots, setSlots] = useState<string[]>([]);
  const [closed, setClosed] = useState(false);
  const [time, setTime] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  const days = useMemo(() => {
    const out: { date: string; dow: number; label: string }[] = [];
    for (let i = 0; i < 14; i++) {
      const d = new Date(); d.setDate(d.getDate() + i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      out.push({ date: iso, dow: d.getDay(), label: `${dayNames[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}` });
    }
    return out;
  }, []);

  useEffect(() => {
    fetch("/api/admin/services").then((r) => r.json()).then((d) => {
      const items = d.items.filter((s: any) => s.active);
      setServices(items);
      if (!serviceId && items[0]) setServiceId(items[0].id);
    });
    fetch("/api/admin/doctors").then((r) => r.json()).then((d) => {
      const items = d.items.filter((x: any) => x.active);
      setDoctors(items);
      if (items[0]) setDoctorId(items[0].id);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!date || !doctorId) return;
    setTime("");
    fetch(`/api/bookings?date=${date}&doctorId=${doctorId}`).then((r) => r.json()).then((d) => {
      setSlots(d.slots || []); setClosed(!!d.closed);
    });
  }, [date, doctorId]);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(""); setBusy(true);
    const r = await fetch("/api/bookings", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ serviceId, doctorId, date, time, patientName: name, phone }),
    });
    const d = await r.json(); setBusy(false);
    if (!r.ok) { setError(d.error || "حدث خطأ"); return; }
    setDone(d.booking);
  }

  if (done) return (
    <main className="mx-auto max-w-2xl px-5 py-20 text-center">
      <div className="rounded-3xl bg-[#f6f1e7] p-10">
        <h1 className="text-3xl font-extrabold text-[#0e5a4d]">تم استلام حجزك</h1>
        <p className="mt-4 text-lg leading-9">
          {done.service.name} مع {done.doctor.name}<br />
          يوم {done.date} الساعة {done.time}<br />
          رقم الحجز: {done.id}
        </p>
        <p className="mt-3 text-neutral-500">سنتصل بك على {done.phone} للتأكيد. الإلغاء أو التأجيل مجانًا حتى 4 ساعات قبل الموعد.</p>
        <Link href="/" className="mt-8 inline-block rounded-xl bg-[#0e5a4d] px-7 py-3 font-bold text-white">العودة للرئيسية</Link>
      </div>
    </main>
  );

  const input = "w-full rounded-xl border border-neutral-300 px-4 py-3 bg-white";
  return (
    <main className="mx-auto max-w-3xl px-5 py-12">
      <Link href="/" className="font-semibold text-[#0e5a4d]">← عيادة نور</Link>
      <h1 className="mt-4 text-4xl font-extrabold">احجز موعدك</h1>
      <p className="mt-2 text-neutral-500">اختر الخدمة والطبيب والموعد، وسنتصل بك للتأكيد.</p>
      <form onSubmit={submit} className="mt-10 space-y-8">
        <section>
          <h2 className="mb-3 text-xl font-bold">1. الخدمة</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {services.map((s) => (
              <button type="button" key={s.id} onClick={() => setServiceId(s.id)}
                className={`rounded-2xl border-2 p-4 text-right ${serviceId === s.id ? "border-[#0e5a4d] bg-[#f6f1e7]" : "border-neutral-200"}`}>
                <span className="font-bold">{s.name}</span>
                <span className="block text-[#0e5a4d]">{s.priceEgp.toLocaleString("ar-EG")} جنيه — {s.durationMin} دقيقة</span>
              </button>
            ))}
          </div>
        </section>
        <section>
          <h2 className="mb-3 text-xl font-bold">2. الطبيب</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {doctors.map((d) => (
              <button type="button" key={d.id} onClick={() => setDoctorId(d.id)}
                className={`rounded-2xl border-2 p-4 text-right ${doctorId === d.id ? "border-[#0e5a4d] bg-[#f6f1e7]" : "border-neutral-200"}`}>
                <span className="font-bold">{d.name}</span>
                <span className="block text-sm text-neutral-500">{d.title}</span>
              </button>
            ))}
          </div>
        </section>
        <section>
          <h2 className="mb-3 text-xl font-bold">3. اليوم</h2>
          <div className="flex flex-wrap gap-2">
            {days.map((d) => (
              <button type="button" key={d.date} onClick={() => setDate(d.date)}
                className={`rounded-xl border px-4 py-2 font-medium ${date === d.date ? "bg-[#0e5a4d] text-white" : "border-neutral-300"}`}>
                {d.label}
              </button>
            ))}
          </div>
          {date && closed && <p className="mt-3 font-medium text-red-600">العيادة إجازة في هذا اليوم، اختر يومًا آخر.</p>}
          {date && !closed && (
            <>
              <h2 className="mb-3 mt-8 text-xl font-bold">4. الوقت المتاح</h2>
              {slots.length === 0 ? <p className="text-neutral-500">لا توجد مواعيد متاحة في هذا اليوم.</p> : (
                <div className="flex flex-wrap gap-2">
                  {slots.map((t) => (
                    <button type="button" key={t} onClick={() => setTime(t)}
                      className={`rounded-xl border px-4 py-2 font-medium ${time === t ? "bg-[#0e5a4d] text-white" : "border-neutral-300"}`}>{t}</button>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
        <section className="grid gap-4 sm:grid-cols-2">
          <div><label className="mb-2 block font-bold">الاسم بالكامل</label>
            <input required value={name} onChange={(e) => setName(e.target.value)} className={input} placeholder="مثال: أحمد علي" /></div>
          <div><label className="mb-2 block font-bold">رقم الموبايل</label>
            <input required value={phone} onChange={(e) => setPhone(e.target.value)} className={input} placeholder="01xxxxxxxxx" inputMode="tel" /></div>
        </section>
        {error && <p className="rounded-xl bg-red-50 p-4 font-medium text-red-700">{error}</p>}
        <button disabled={busy || !time} className="w-full rounded-xl bg-[#0e5a4d] py-4 text-lg font-bold text-white disabled:opacity-40">
          {busy ? "جارٍ الحجز…" : "تأكيد الحجز"}
        </button>
      </form>
    </main>
  );
}
export default function Book() { return <Suspense><BookInner /></Suspense>; }
