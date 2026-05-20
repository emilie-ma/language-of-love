import { redirect } from "next/navigation";

/** Legacy dashboard — land on Record after onboarding. */
export default function HomePage() {
  redirect("/record");
}
