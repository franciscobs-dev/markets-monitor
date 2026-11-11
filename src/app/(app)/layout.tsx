import Link from "next/link";
import { redirect } from "next/navigation";
import { HeaderSearch } from "@/components/HeaderSearch";
import { MarketStatus } from "@/components/MarketStatus";
import { SectionNav } from "@/components/SectionNav";
import { TickerBar } from "@/components/TickerBar";
import { UserMenu } from "@/components/UserMenu";
import { translate } from "@/i18n/messages";
import { getPreferences } from "@/lib/preferences";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const { user, locale } = await getPreferences();
  if (!user) redirect("/login");

  return (
    <div className="flex min-h-dvh min-w-0 flex-col">
      <div className="sticky top-0 z-20 min-w-0">
        <header className="flex h-12 items-center gap-3 border-b border-line bg-panel px-3">
          <Link href="/" className="shrink-0 font-mono text-xs font-semibold uppercase tracking-[0.2em] text-accent">
            {translate(locale, "app.name")}
          </Link>
          <div className="flex min-w-0 flex-1 justify-center"><HeaderSearch /></div>
          <UserMenu email={user.email ?? ""} />
        </header>
        <SectionNav />
        <TickerBar />
      </div>
      <MarketStatus />
      <div className="min-w-0 flex-1">{children}</div>
      <footer className="border-t border-line px-3 py-2 text-xs text-muted">{translate(locale, "footer.sources")}</footer>
    </div>
  );
}
