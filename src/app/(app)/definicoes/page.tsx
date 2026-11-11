import Link from "next/link";
import { redirect } from "next/navigation";
import { SettingsForm } from "@/components/SettingsForm";
import { translate } from "@/i18n/messages";
import { getPreferences } from "@/lib/preferences";

export default async function SettingsPage() {
  const { user, locale } = await getPreferences();
  if (!user) redirect("/login");
  return (
    <main className="mx-auto w-full max-w-2xl p-3 sm:p-4">
      <Link href="/" className="text-muted hover:text-text">← {translate(locale, "instrument.back")}</Link>
      <h1 className="my-3 text-xl font-semibold">{translate(locale, "settings.title")}</h1>
      <SettingsForm userId={user.id} />
    </main>
  );
}
