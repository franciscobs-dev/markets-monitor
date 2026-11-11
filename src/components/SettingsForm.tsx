"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useLocale, useT } from "@/i18n";
import type { Locale } from "@/lib/format";
import type { Theme } from "@/lib/preferences";
import { createBrowserClient } from "@/lib/supabase/client";
import { Panel } from "./Panel";
import { useTheme } from "./ThemeProvider";
import { WatchlistManager } from "./WatchlistManager";

function Choice<T extends string>({ legend, name, value, options, onChange }: {
  legend: string; name: string; value: T; options: { value: T; label: string }[]; onChange: (value: T) => void;
}) {
  return (
    <fieldset className="p-4">
      <legend className="sr-only">{legend}</legend>
      <div className="flex gap-2">
        {options.map((option) => (
          <label key={option.value}
            className={`cursor-pointer rounded-md border px-3 py-1.5 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--focus)] ${option.value === value ? "border-accent text-text" : "border-line text-muted hover:text-text"}`}>
            <input type="radio" name={name} value={option.value} checked={option.value === value}
              onChange={() => onChange(option.value)} className="sr-only" />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Language, theme and watchlist management. Changes apply at once and are saved to the profile. */
export function SettingsForm({ userId }: { userId: string }) {
  const t = useT();
  const { locale, setLocale } = useLocale();
  const { theme, setTheme } = useTheme();
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  /** Applies a preference, saves it, and reverts it if saving fails. */
  async function save(apply: () => void, revert: () => void, patch: { locale?: Locale; theme?: Theme }) {
    setFailed(false);
    apply();
    const { error } = await createBrowserClient().from("profiles").update(patch).eq("id", userId);
    if (error) {
      revert();
      setFailed(true);
      return;
    }
    // Texts rendered on the server (page titles, header, footer) follow the saved profile.
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3">
      <Panel title={t("settings.language")}>
        <Choice legend={t("settings.language")} name="locale" value={locale}
          options={[{ value: "pt", label: "Português" }, { value: "en", label: "English" }]}
          onChange={(next) => save(() => setLocale(next), () => setLocale(locale), { locale: next })} />
      </Panel>
      <Panel title={t("settings.theme")}>
        <Choice legend={t("settings.theme")} name="theme" value={theme}
          options={[{ value: "dark", label: t("settings.theme.dark") }, { value: "light", label: t("settings.theme.light") }]}
          onChange={(next) => save(() => setTheme(next), () => setTheme(theme), { theme: next })} />
      </Panel>
      <p role="alert" className={failed ? "text-down" : "sr-only"}>{failed ? t("settings.error") : ""}</p>
      <Panel title={t("settings.watchlists")}>
        <div className="p-4"><WatchlistManager /></div>
      </Panel>
    </div>
  );
}
