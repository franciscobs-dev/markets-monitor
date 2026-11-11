import Link from "next/link";
import { translate } from "@/i18n/messages";
import { getPreferences } from "@/lib/preferences";

export default async function NotFound() {
  const { locale } = await getPreferences();
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-4">
      <h1 className="text-xl font-semibold">{translate(locale, "notFound.title")}</h1>
      <Link href="/" className="mt-3 text-accent underline underline-offset-2">{translate(locale, "instrument.back")}</Link>
    </main>
  );
}
