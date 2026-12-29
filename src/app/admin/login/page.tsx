"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
export default function Login() {
  const [email, setEmail] = useState("admin@noor.clinic");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const router = useRouter();
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = await fetch("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
    if (!r.ok) { setError("بيانات الدخول غير صحيحة"); return; }
    router.push("/admin");
  }
  const input = "w-full rounded-xl border border-neutral-300 px-4 py-3";
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5">
      <h1 className="text-3xl font-extrabold text-[#0e5a4d]">دخول إدارة العيادة</h1>
      <form onSubmit={submit} className="mt-8 space-y-4">
        <input className={input} value={email} onChange={(e) => setEmail(e.target.value)} type="email" required />
        <input className={input} value={password} onChange={(e) => setPassword(e.target.value)} type="password" placeholder="كلمة المرور" required />
        {error && <p className="font-medium text-red-600">{error}</p>}
        <button className="w-full rounded-xl bg-[#0e5a4d] py-3.5 font-bold text-white">دخول</button>
      </form>
    </main>
  );
}
