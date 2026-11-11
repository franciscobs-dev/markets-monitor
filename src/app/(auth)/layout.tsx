import { translate } from "@/i18n/messages";
import { getPreferences } from "@/lib/preferences";

export default async function AuthLayout({ children }: LayoutProps<"/">) {
  const { locale } = await getPreferences();
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-4 py-10">
      <p className="font-mono text-xs uppercase tracking-[0.2em] text-accent">{translate(locale, "app.name")}</p>
      <p className="mt-2 text-muted">{translate(locale, "app.tagline")}</p>
      <div className="mt-8 rounded-lg border border-line bg-panel p-6">{children}</div>
    </main>
  );
}
