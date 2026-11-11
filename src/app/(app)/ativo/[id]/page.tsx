import Link from "next/link";
import { notFound } from "next/navigation";
import { InstrumentChart } from "@/components/InstrumentChart";
import { InstrumentHeader } from "@/components/InstrumentHeader";
import { translate } from "@/i18n/messages";
import { toPublic } from "@/lib/api/handlers";
import { getInstrument } from "@/lib/market/catalog";
import { getPreferences } from "@/lib/preferences";

export default async function InstrumentPage({ params }: PageProps<"/ativo/[id]">) {
  const { id } = await params;
  const [instrument, { locale }] = await Promise.all([getInstrument(id.toLowerCase()), getPreferences()]);
  if (!instrument) notFound();
  const publicInstrument = toPublic(instrument);

  return (
    <main className="mx-auto w-full max-w-5xl p-3 sm:p-4">
      <Link href="/" className="text-muted hover:text-text">← {translate(locale, "instrument.back")}</Link>
      <section className="mt-3 rounded-lg border border-line bg-panel">
        <InstrumentHeader instrument={publicInstrument} />
        <div className="border-t border-line">
          <InstrumentChart instrumentId={publicInstrument.id} />
        </div>
      </section>
    </main>
  );
}
