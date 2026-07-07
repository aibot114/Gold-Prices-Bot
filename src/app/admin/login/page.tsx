import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createSessionToken } from "@/lib/admin-auth";

async function login(formData: FormData) {
  "use server";
  const password = formData.get("password");
  if (!process.env.ADMIN_PASSWORD || password !== process.env.ADMIN_PASSWORD) {
    redirect("/admin/login?error=1");
  }
  const cookieStore = await cookies();
  cookieStore.set("admin_session", createSessionToken(), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/admin",
    maxAge: 30 * 24 * 60 * 60,
  });
  redirect("/admin");
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <main dir="ltr" lang="en" className="flex min-h-screen items-center justify-center bg-zinc-950 p-6">
      <form action={login} className="w-full max-w-sm space-y-4">
        <h1 className="text-xl font-semibold text-amber-400">🥇 Gold Bot Admin</h1>
        {error && <p className="text-sm text-red-400">Wrong password, try again.</p>}
        <input
          type="password"
          name="password"
          placeholder="Admin password"
          required
          className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-zinc-100 outline-none focus:border-amber-400"
        />
        <button
          type="submit"
          className="w-full rounded-lg bg-amber-400 px-4 py-2 font-medium text-zinc-950 hover:bg-amber-300"
        >
          Sign in
        </button>
      </form>
    </main>
  );
}
