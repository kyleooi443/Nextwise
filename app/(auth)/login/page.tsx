import { redirect } from "next/navigation";
import { safeNext } from "@/lib/auth/validation";

export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const query = new URLSearchParams({ account: "login" });
  if (params.next) query.set("next", safeNext(params.next));
  if (params.error === "link") query.set("error", "link");
  redirect(`/settings?${query}`);
}
