// Single-clinic customization lives here. To re-customize for another
// clinic: change this config + seed data + brand colors in globals.css.
export const clinic = {
  name: "عيادة نور",
  tagline: "لطب وتجميل الأسنان",
  city: "مدينة نصر، القاهرة",
  address: "14 شارع مصطفى النحاس، مدينة نصر، القاهرة — الدور الثالث",
  phoneDisplay: "0100 123 4567",
  whatsappNumber: "201001234567",
  email: "hello@noor.clinic",
};
export const dayNames = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
export const fmtEgp = (n: number) => `${n.toLocaleString("ar-EG")} جنيه`;
