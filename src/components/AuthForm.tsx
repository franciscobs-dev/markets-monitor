"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useT } from "@/i18n";
import type { MessageKey } from "@/i18n/pt";
import { createBrowserClient } from "@/lib/supabase/client";

type Notice = { kind: "error" | "info"; key: MessageKey };

const MIN_PASSWORD = 8;

/** Sign-in and sign-up form. `mode` decides the action and the secondary links. */
export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const t = useT();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  const fail = (key: MessageKey) => setNotice({ kind: "error", key });

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!email.trim()) return fail("auth.error.emailRequired");
    if (mode === "register" && password.length < MIN_PASSWORD) return fail("auth.error.passwordShort");

    setBusy(true);
    setNotice(null);
    const supabase = createBrowserClient();
    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) return fail(error.status === 400 ? "auth.error.invalid" : "auth.error.generic");
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
        });
        if (error) return fail(error.code === "user_already_exists" ? "auth.error.exists" : "auth.error.generic");
        if (!data.session) return setNotice({ kind: "info", key: "auth.confirmEmail" });
      }
      router.replace("/");
      router.refresh();
    } catch {
      fail("auth.error.generic");
    } finally {
      setBusy(false);
    }
  }

  async function sendMagicLink() {
    if (!email.trim()) return fail("auth.error.emailRequired");
    setBusy(true);
    setNotice(null);
    try {
      const { error } = await createBrowserClient().auth.signInWithOtp({
        email: email.trim(),
        options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}/auth/callback` },
      });
      setNotice(error ? { kind: "error", key: "auth.error.generic" } : { kind: "info", key: "auth.magicLinkSent" });
    } catch {
      fail("auth.error.generic");
    } finally {
      setBusy(false);
    }
  }

  const field = "mt-1 w-full rounded-md border border-line bg-panel-2 px-3 py-2 text-text placeholder:text-muted";

  return (
    // method="post": if the form is submitted before the page is interactive, the password never ends up in the URL.
    <form method="post" onSubmit={submit} noValidate>
      <h1 className="text-lg font-semibold">{t(mode === "login" ? "auth.login.title" : "auth.register.title")}</h1>

      <label className="mt-5 block text-muted" htmlFor="email">{t("auth.email")}</label>
      <input id="email" name="email" type="email" autoComplete="email" required className={field}
        value={email} onChange={(e) => setEmail(e.target.value)} />

      <label className="mt-4 block text-muted" htmlFor="password">{t("auth.password")}</label>
      <input id="password" name="password" type="password" required minLength={mode === "register" ? MIN_PASSWORD : undefined}
        autoComplete={mode === "login" ? "current-password" : "new-password"}
        aria-describedby={mode === "register" ? "password-hint" : undefined}
        className={field} value={password} onChange={(e) => setPassword(e.target.value)} />
      {mode === "register" && <p id="password-hint" className="mt-1 text-xs text-muted">{t("auth.passwordHint")}</p>}

      <p role={notice?.kind === "error" ? "alert" : "status"} aria-live="polite"
        className={`mt-4 min-h-5 text-sm ${notice?.kind === "error" ? "text-down" : "text-text"}`}>
        {notice ? t(notice.key) : ""}
      </p>

      <button type="submit" disabled={busy}
        className="mt-2 w-full rounded-md bg-accent px-3 py-2 font-medium text-accent-text disabled:opacity-60">
        {t(mode === "login" ? "auth.signIn" : "auth.signUp")}
      </button>

      {mode === "login" && (
        <button type="button" disabled={busy} onClick={sendMagicLink}
          className="mt-2 w-full rounded-md border border-line px-3 py-2 text-text disabled:opacity-60">
          {t("auth.magicLink")}
        </button>
      )}

      <p className="mt-5 text-muted">
        {t(mode === "login" ? "auth.noAccount" : "auth.haveAccount")}{" "}
        <Link className="text-accent underline underline-offset-2" href={mode === "login" ? "/registo" : "/login"}>
          {t(mode === "login" ? "auth.register.title" : "auth.login.title")}
        </Link>
      </p>
    </form>
  );
}
