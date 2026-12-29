import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { randomBytes, scryptSync } from "node:crypto";

const db = new DatabaseSync(new URL("./dev.db", import.meta.url).pathname);
db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
const ins = (table, data) => {
  const cols = Object.keys(data);
  db.prepare(`INSERT INTO ${table} (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`)
    .run(...cols.map((c) => (typeof data[c] === "boolean" ? (data[c] ? 1 : 0) : data[c])));
};
const prisma = {
  chatMessage: { deleteMany: async () => db.exec("DELETE FROM ChatMessage") },
  chatSession: { deleteMany: async () => db.exec("DELETE FROM ChatSession") },
  booking: { deleteMany: async () => db.exec("DELETE FROM Booking") },
  knowledgeEntry: { deleteMany: async () => db.exec("DELETE FROM KnowledgeEntry"), create: async ({data}) => ins("KnowledgeEntry", data) },
  workingHour: { deleteMany: async () => db.exec("DELETE FROM WorkingHour"), create: async ({data}) => ins("WorkingHour", data) },
  service: { deleteMany: async () => db.exec("DELETE FROM Service"), create: async ({data}) => ins("Service", data) },
  doctor: { deleteMany: async () => db.exec("DELETE FROM Doctor"), create: async ({data}) => ins("Doctor", data) },
  adminUser: { deleteMany: async () => db.exec("DELETE FROM AdminUser"), create: async ({data}) => ins("AdminUser", data) },
  $disconnect: async () => db.close(),
};
const hash = (pw) => {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(pw, salt, 64).toString("hex")}`;
};

async function main() {
  await prisma.chatMessage.deleteMany();
  await prisma.chatSession.deleteMany();
  await prisma.booking.deleteMany();
  await prisma.knowledgeEntry.deleteMany();
  await prisma.workingHour.deleteMany();
  await prisma.service.deleteMany();
  await prisma.doctor.deleteMany();
  await prisma.adminUser.deleteMany();

  await prisma.adminUser.create({
    data: {
      email: "admin@noor.clinic",
      passwordHash: hash("admin123"),
      name: "إدارة العيادة",
      role: "admin",
    },
  });

  const services = [
    ["كشف واستشارة", "فحص شامل للأسنان واللثة مع خطة علاج مكتوبة وأشعة عند الحاجة.", 300, 30],
    ["تنظيف وتلميع", "إزالة الجير والتصبغات السطحية وتلميع الأسنان في جلسة واحدة.", 650, 45],
    ["تبييض بالليزر", "تبييض داخل العيادة بجلسة واحدة مع حماية اللثة قبل وبعد الجلسة.", 3500, 60],
    ["حشو تجميلي", "حشو بلون الأسنان للضروس والأسنان الأمامية مع عزل كامل أثناء العمل.", 1200, 45],
    ["علاج جذور", "علاج عصب بأجهزة دوّارة وقياس إلكتروني لطول الجذر، غالبًا في جلسة إلى جلستين.", 2800, 60],
    ["زراعة أسنان", "زرعة تيتانيوم سويسرية مع تركيبة زيركون، تشمل المتابعة بعد الزراعة.", 18000, 90],
    ["تقويم شفاف", "قوالب شفافة متحركة مع خطة رقمية ثلاثية الأبعاد ومتابعة شهرية.", 45000, 45],
    ["فينير زيركون", "قشرة زيركون للسن الواحد بتصميم رقمي واختيار درجة اللون مع المريض.", 6000, 60],
  ];
  for (const [name, description, priceEgp, durationMin] of services)
    await prisma.service.create({ data: { name, description, priceEgp, durationMin } });

  const doctors = [
    ["د. سارة محمود", "استشاري طب وتجميل الأسنان", "تجميل وزراعة الأسنان", "خبرة 12 سنة في تجميل الأسنان والزراعة، وحاصلة على زمالة كلية الجراحين الملكية. تهتم بشرح خطة العلاج للمريض قبل البدء في أي خطوة."],
    ["د. كريم عادل", "أخصائي علاج الجذور", "علاج جذور وحشوات", "متخصص في علاج الجذور بالمجهر الجراحي، ويركز على إنهاء العلاج في أقل عدد جلسات ممكن من غير ألم."],
    ["د. منى الشاذلي", "أخصائي تقويم الأسنان", "تقويم شفاف ومعدني", "تعمل على تقويم الكبار والمراهقين، بما فيه التقويم الشفاف، مع متابعة دورية وخطة زمنية واضحة من أول زيارة."],
  ];
  for (const [name, title, specialty, bio] of doctors)
    await prisma.doctor.create({ data: { name, title, specialty, bio } });

  // 0=Sunday .. 6=Saturday. Friday (5) closed.
  for (let d = 0; d < 7; d++)
    await prisma.workingHour.create({
      data: { dayOfWeek: d, openTime: "10:00", closeTime: "22:00", closed: d === 5 },
    });

  const knowledge = [
    ["العنوان والوصول", "العيادة في 14 شارع مصطفى النحاس، مدينة نصر، القاهرة، الدور الثالث. أقرب محطة مترو: الاستاد. يوجد جراج مدفوع أسفل المبنى.", "info"],
    ["طرق الدفع والتقسيط", "نقبل الكاش والفيزا وإنستا باي. الزراعة والتقويم والفينير يمكن تقسيطها على دفعات أثناء خطة العلاج، ويتم الاتفاق على جدول الدفع قبل البدء.", "policy"],
    ["إلغاء أو تأجيل الحجز", "يمكن إلغاء أو تأجيل الحجز مجانًا حتى 4 ساعات قبل الموعد. التأجيل المتكرر في نفس اليوم قد يتطلب تأكيدًا هاتفيًا للحجز التالي.", "policy"],
    ["هل الكشف يشمل الأشعة؟", "الكشف يشمل الفحص وخطة العلاج. الأشعة البانوراما عند الحاجة بسعر منفصل يتم إبلاغ المريض به قبل عملها.", "faq"],
    ["مدة جلسة التبييض", "جلسة التبييض بالليزر تستغرق حوالي ساعة داخل العيادة، وينصح بتجنب المشروبات الملونة 48 ساعة بعدها.", "faq"],
    ["حالات الطوارئ", "لألم شديد أو تورم أو كسر في سن، اتصل بالعيادة مباشرة على رقمها المعلن وسنحاول توفير أقرب موعد طوارئ في نفس اليوم حسب التوفر.", "info"],
    ["تعقيم الأدوات", "كل الأدوات تعقم في أوتوكلاف وتفتح أمام المريض، وتستخدم أدوات أحادية الاستخدام قدر الإمكان.", "info"],
  ];
  for (const [title, content, category] of knowledge)
    await prisma.knowledgeEntry.create({ data: { title, content, category } });

  console.log("Seed done. Admin: admin@noor.clinic / admin123 (change it!)");
}
main().finally(() => prisma.$disconnect());
