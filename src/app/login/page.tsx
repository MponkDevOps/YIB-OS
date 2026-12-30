import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import LoginForm from "./login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await getSessionUser()) redirect("/");
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm border-t-8 border-red-800 pt-6">
        <h1 className="text-3xl font-bold">YIB Wushu OS</h1>
        <p className="mt-1">Yayasan Inti Bayangan</p>
        <LoginForm />
      </div>
    </main>
  );
}
