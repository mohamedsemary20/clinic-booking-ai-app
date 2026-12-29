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
          <div className="relative">
            <img src="/images/hero.jpg" alt="غرفة علاج أسنان حديثة ومضيئة بتجهيزات متطورة في عيادة نور" className="aspect-[4/3] w-full rounded-[2rem] object-cover shadow-xl" />
            <div className="absolute bottom-5 right-5 rounded-2xl bg-white/95 px-5 py-4 shadow-lg backdrop-blur">
              <p className="font-extrabold text-[#0e5a4d]">حجز في دقيقة</p>
              <p className="text-sm text-neutral-600">من الموقع أو الشات أو واتساب — وموعدك بيتسجل فورًا</p>
            </div>
          </div>
        </div>
      </section>

      <section className="border-b border-neutral-100 bg-white">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-5 py-10 text-center md:grid-cols-4">
          {[["أسعار معلنة", "كل خدمة بسعرها قبل ما تبدأ"], ["خطة علاج مكتوبة", "الخيارات والتكلفة والمدة بوضوح"], ["تعقيم صارم", "أدوات معقمة بالأوتوكلاف وتُفتح أمامك"], ["مواعيد مسائية", "حتى 10 بالليل، السبت للخميس"]].map(([t, d]) => (
            <div key={t}><p className="text-lg font-extrabold text-[#0e5a4d]">{t}</p><p className="mt-1 text-sm text-neutral-500">{d}</p></div>
          ))}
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

      <section className="mx-auto max-w-6xl px-5 py-16 md:py-20">
        <h2 className="text-3xl font-extrabold">جوه العيادة</h2>
        <p className="mt-2 text-neutral-500">صور توضيحية لأجواء العيادة وتجهيزاتها.</p>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          <figure className="overflow-hidden rounded-3xl md:col-span-2">
            <img src="/images/dentist.jpg" alt="طبيب أسنان يفحص مريضة على كرسي العلاج داخل العيادة" className="aspect-[16/10] w-full object-cover transition duration-500 hover:scale-[1.03]" loading="lazy" />
          </figure>
          <figure className="overflow-hidden rounded-3xl">
            <img src="/images/smile.jpg" alt="مريض يبتسم أثناء اختيار درجة لون الأسنان مع طبيب الأسنان" className="aspect-[16/10] h-full w-full object-cover transition duration-500 hover:scale-[1.03] md:aspect-auto" loading="lazy" />
          </figure>
          <figure className="overflow-hidden rounded-3xl">
            <img src="/images/equipment.jpg" alt="غرفة علاج مجهزة بأدوات أسنان معقمة جاهزة لاستقبال المريض" className="aspect-[16/10] w-full object-cover transition duration-500 hover:scale-[1.03]" loading="lazy" />
          </figure>
          <figure className="overflow-hidden rounded-3xl">
            <img src="/images/reception.jpg" alt="منطقة استقبال واسعة ومضيئة في عيادة أسنان حديثة" className="aspect-[16/10] w-full object-cover transition duration-500 hover:scale-[1.03]" loading="lazy" />
          </figure>
          <figure className="overflow-hidden rounded-3xl">
            <img src="/images/family.jpg" alt="أب وابنته يناقشان خطة علاج الأسنان مع الطبيب" className="aspect-[16/10] w-full object-cover transition duration-500 hover:scale-[1.03]" loading="lazy" />
          </figure>
        </div>
        <div className="mt-16 grid items-center gap-10 md:grid-cols-2">
          <img src="/images/cleaning.jpg" alt="تنظيف وإزالة جير الأسنان بأدوات دقيقة داخل العيادة" className="aspect-[4/3] w-full rounded-[2rem] object-cover shadow-lg" loading="lazy" />
          <div>
            <h2 className="text-3xl font-extrabold">زيارتك الأولى هتمشي إزاي؟</h2>
            <ol className="mt-8 space-y-6">
              {[["كشف وفحص شامل", "نسمع شكوتك ونفحص أسنانك، وأشعة عند الحاجة فقط."], ["خطة وسعر واضحين", "الخيارات والتكلفة والمدة مكتوبة قبل أي إجراء."], ["علاج هادي خطوة خطوة", "بنشرح كل خطوة قبل تنفيذها، وتقدر توقفنا في أي لحظة."], ["متابعة بعد الجلسة", "نتواصل للاطمئنان عليك ونذكّرك بموعد المتابعة."]].map(([t, d], i) => (
                <li key={t} className="flex gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0e5a4d] font-extrabold text-white">{i + 1}</span>
                  <div><p className="text-lg font-bold">{t}</p><p className="text-neutral-600">{d}</p></div>
                </li>
              ))}
            </ol>
            <Link href="/book" className="mt-8 inline-block rounded-xl bg-[#0e5a4d] px-7 py-3.5 font-bold text-white hover:bg-[#093f35]">احجز زيارتك الأولى</Link>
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
