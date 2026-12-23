import { redirect } from "next/navigation";

export default function Signup() {
  redirect("/settings?account=signup");
}
