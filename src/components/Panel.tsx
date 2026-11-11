"use client";

import { Component, type ReactNode } from "react";
import { useT } from "@/i18n";

type BoundaryProps = { children: ReactNode; fallback: (retry: () => void) => ReactNode };

class ErrorBoundary extends Component<BoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error("[panel]", error);
  }

  render() {
    if (this.state.failed) return this.props.fallback(() => this.setState({ failed: false }));
    return this.props.children;
  }
}

function PanelError({ retry }: { retry: () => void }) {
  const t = useT();
  return (
    <div role="alert" className="flex flex-col items-start gap-3 p-4">
      <p className="text-muted">{t("error.panel")}</p>
      <button type="button" onClick={retry} className="rounded-md border border-line px-3 py-1.5 text-text hover:bg-panel-2">
        {t("error.retry")}
      </button>
    </div>
  );
}

/**
 * One zone of the dashboard: a titled surface with its own error boundary,
 * so a failure inside it leaves the other zones working.
 */
export function Panel({ title, actions, className = "", children }: {
  title: string; actions?: ReactNode; className?: string; children: ReactNode;
}) {
  return (
    <section className={`flex min-w-0 flex-col rounded-lg border border-line bg-panel ${className}`}>
      <header className="flex min-h-10 items-center justify-between gap-3 border-b border-line px-3 py-1.5">
        <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">{title}</h2>
        {actions}
      </header>
      <div className="min-h-0 min-w-0 flex-1">
        <ErrorBoundary fallback={(retry) => <PanelError retry={retry} />}>{children}</ErrorBoundary>
      </div>
    </section>
  );
}
