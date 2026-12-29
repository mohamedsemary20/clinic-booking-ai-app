import Link from "next/link";
import { prisma } from "@/lib/db";
import { clinic, dayNames, fmtEgp } from "@/lib/clinic";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [services, doctors, hours, faqs] = await Promise.all([
    prisma.service.findMany({ where: { active: true }, orderBy: { id: "asc" } }),
    prisma.doctor.findMany({ where: { active: true }, orderBy: { id: "asc" } }),
    prisma.workingHour.findMany({ orderBy: { dayOfWeek: "asc" } }),
    prisma.knowledgeEntry.findMany({ where: { active: true, category: "faq" } }),
  ]);
  const wa = `https://wa.me/${clinic.whatsappNumber}?text=${encodeURIComponent("أهلًا، عايز أحجز موعد في عيادة نور")}`;

  return (
    <main>
      <header className="sticky top-0 z-40 border-b border-neutral-100 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <div>
            <p className="text-xl font-extrabold text-[#0e5a4d]">{clinic.name}</p>
            <p className="text-sm text-neutral-500">{clinic.tagline} — {clinic.city}</p>
          </div>
          <nav className="hidden gap-6 text-[15px] font-medium md:flex">
            <a href="#services" className="hover:text-[#0e5a4d]">الخدمات والأسعار</a>
            <a href="#doctors" className="hover:text-[#0e5a4d]">الأطباء</a>
            <a href="#hours" className="hover:text-[#0e5a4d]">المواعيد</a>
            <a href="#faq" className="hover:text-[#0e5a4d]">أسئلة شائعة</a>
          </nav>
          <Link href="/book" className="rounded-xl bg-[#0e5a4d] px-5 py-2.5 font-semibold text-white hover:bg-[#093f35]">احجز موعدك</Link>
        </div>
      </header>

      <section className="bg-[#f6f1e7]">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-16 md:grid-cols-2 md:py-24">
          <div className="reveal">
            <p className="mb-3 font-semibold text-[#0e5a4d]">{clinic.city}</p>
            <h1 className="text-4xl font-extrabold leading-snug md:text-5xl">
              ابتسامتك تستاهل عناية هادية وخطة واضحة من أول زيارة
            </h1>
            <p className="mt-5 text-lg text-neutral-600">
              كشف شامل وخطة علاج مكتوبة بالأسعار قبل ما نبدأ، وحجز أونلاين في دقيقة.
              ولو عندك سؤال، مساعدنا الذكي يرد عليك من بيانات العيادة في أي وقت.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/book" className="rounded-xl bg-[#0e5a4d] px-7 py-3.5 font-bold text-white hover:bg-[#093f35]">احجز أونلاين</Link>
              <a href={wa} target="_blank" className="rounded-xl border-2 border-[#0e5a4d] px-7 py-3.5 font-bold text-[#0e5a4d] hover:bg-[#0e5a4d] hover:text-white">احجز على واتساب</a>
            </div>
            <p className="mt-5 text-neutral-500">للحجز الهاتفي: <span dir="ltr" className="font-semibold text-neutral-800">{clinic.phoneDisplay}</span></p>
          </div>
          <div className="rounded-3xl bg-[#0e5a4d] p-8 text-white md:p-10">
            <h2 className="text-2xl font-bold">ليه مرضانا بيختارونا؟</h2>
            <ul className="mt-6 space-y-5 text-[17px] leading-8">
              <li><strong>أسعار معلنة:</strong> كل خدمة بسعرها على الموقع، من غير مفاجآت.</li>
              <li><strong>خطة قبل العلاج:</strong> نشرح الخيارات والتكلفة والمدة قبل أي خطوة.</li>
              <li><strong>تعقيم صارم:</strong> أدوات معقمة بالأوتوكلاف وتُفتح أمامك.</li>
              <li><strong>متابعة بعد الجلسة:</strong> نتواصل معك للاطمئنان وتذكيرك بموعدك.</li>
            </ul>
          </div>
        </div>
      </section>

      <section id="services" className="mx-auto max-w-6xl px-5 py-16 md:py-20">
        <h2 className="text-3xl font-extrabold">الخدمات والأسعار</h2>
        <p className="mt-2 text-neutral-500">الأسعار نهائية للخدمة المذكورة، وأي خطوة إضافية يتم الاتفاق عليها معك قبل تنفيذها.</p>
        <div className="mt-10 divide-y divide-neutral-100 border-y border-neutral-100">
          {services.map((s) => (
            <div key={s.id} className="grid gap-2 py-6 md:grid-cols-[1fr_auto] md:items-center">
              <div>
                <h3 className="text-xl font-bold">{s.name}</h3>
                <p className="text-neutral-500">{s.description} <span className="text-sm">({s.durationMin} دقيقة)</span></p>
              </div>
              <div className="flex items-center gap-4">
                <p className="text-xl font-extrabold text-[#0e5a4d]">{fmtEgp(s.priceEgp)}</p>
                <Link href={`/book?service=${s.id}`} className="rounded-lg border border-[#0e5a4d] px-4 py-2 font-semibold text-[#0e5a4d] hover:bg-[#0e5a4d] hover:text-white">احجز</Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section id="doctors" className="bg-[#f6f1e7]">
        <div className="mx-auto max-w-6xl px-5 py-16 md:py-20">
          <h2 className="text-3xl font-extrabold">أطباؤنا</h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {doctors.map((d) => (
              <article key={d.id} className="rounded-3xl bg-white p-7 shadow-sm">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#0e5a4d] text-2xl font-extrabold text-white">
                  {d.name.replace("د. ", "").charAt(0)}
                </div>
                <h3 className="mt-5 text-xl font-bold">{d.name}</h3>
                <p className="font-medium text-[#0e5a4d]">{d.title}</p>
                <p className="mt-3 leading-8 text-neutral-600">{d.bio}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="hours" className="mx-auto grid max-w-6xl gap-10 px-5 py-16 md:grid-cols-2 md:py-20">
        <div>
          <h2 className="text-3xl font-extrabold">مواعيد العمل</h2>
          <div className="mt-6 divide-y divide-neutral-100 border-y border-neutral-100">
            {hours.map((h) => (
              <div key={h.id} className="flex justify-between py-3">
                <span className="font-medium">{dayNames[h.dayOfWeek]}</span>
                <span className={h.closed ? "font-semibold text-red-600" : "text-neutral-600"}>
                  {h.closed ? "إجازة" : `من ${h.openTime} إلى ${h.closeTime}`}
                </span>
              </div>
            ))}
          </div>
        </div>
        <div>
          <h2 className="text-3xl font-extrabold">العنوان</h2>
          <p className="mt-6 text-lg leading-9 text-neutral-600">{clinic.address}</p>
          <p className="mt-2 text-neutral-500">أقرب محطة مترو: الاستاد — يوجد جراج مدفوع أسفل المبنى.</p>
          <a href={wa} target="_blank" className="mt-6 inline-block rounded-xl bg-[#0e5a4d] px-6 py-3 font-bold text-white hover:bg-[#093f35]">كلمنا على واتساب</a>
        </div>
      </section>

      <section id="faq" className="bg-[#f6f1e7]">
        <div className="mx-auto max-w-4xl px-5 py-16 md:py-20">
          <h2 className="text-3xl font-extrabold">أسئلة شائعة</h2>
          <div className="mt-8 space-y-4">
            {faqs.map((f) => (
              <details key={f.id} className="rounded-2xl bg-white p-6 shadow-sm">
                <summary className="cursor-pointer text-lg font-bold">{f.title}</summary>
                <p className="mt-3 leading-8 text-neutral-600">{f.content}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <footer className="bg-[#093f35] text-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-10 md:flex-row md:items-center md:justify-between">
          <p className="font-bold">{clinic.name} {clinic.tagline}</p>
          <p className="opacity-80">{clinic.address} — <span dir="ltr">{clinic.phoneDisplay}</span></p>
          <Link href="/admin" className="opacity-70 hover:opacity-100">دخول الإدارة</Link>
        </div>
      </footer>

      <div className="fixed bottom-0 right-0 z-40 flex w-full gap-2 border-t bg-white p-3 md:hidden">
        <Link href="/book" className="flex-1 rounded-xl bg-[#0e5a4d] py-3 text-center font-bold text-white">احجز موعدك</Link>
        <a href={wa} target="_blank" className="flex-1 rounded-xl border-2 border-[#0e5a4d] py-3 text-center font-bold text-[#0e5a4d]">واتساب</a>
      </div>
    </main>
  );
}
