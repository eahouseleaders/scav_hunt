"use client";

import { XIcon } from "./icons";
import { EmptyArt, type ArtKind } from "./illustrations";
import Link from "next/link";
import { useEffect, useState, type ButtonHTMLAttributes, type InputHTMLAttributes } from "react";

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

// Engineers Australia button styles: solid red ("Become a member"), outlined red
// ("My account"), plain text, and solid navy for destructive actions so they
// never look like the primary red button next to them.
type Variant = "primary" | "secondary" | "ghost" | "danger";
const variants: Record<Variant, string> = {
  primary: "bg-brand-600 text-white hover:bg-brand-700 disabled:bg-brand-300",
  secondary: "border-2 border-brand-600 bg-white text-brand-600 hover:bg-brand-50 disabled:border-brand-300 disabled:text-brand-300",
  ghost: "bg-transparent text-navy hover:bg-navy-50",
  danger: "bg-navy text-white hover:bg-navy-800 disabled:bg-navy-300",
};

export function Button({
  variant = "primary",
  className,
  loading,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean }) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-md px-4 py-3 text-base font-bold transition active:scale-[0.98] disabled:cursor-not-allowed",
        variants[variant],
        className,
      )}
    >
      {loading && <Spinner className="h-4 w-4" />}
      {children}
    </button>
  );
}

export function LinkButton({
  href,
  variant = "primary",
  className,
  children,
}: {
  href: string;
  variant?: Variant;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-md px-4 py-3 text-base font-bold transition",
        variants[variant],
        className,
      )}
    >
      {children}
    </Link>
  );
}

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...rest}
      className={cx(
        "w-full rounded-md border border-zinc-400 bg-white px-4 py-3 text-base outline-none focus:border-navy focus:ring-2 focus:ring-navy-100",
        className,
      )}
    />
  );
}

export function Label({ children }: { children: React.ReactNode }) {
  return <label className="mb-1 block text-sm font-bold text-zinc-700">{children}</label>;
}

export function Card({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cx("rounded-md border border-zinc-300 bg-white p-4", className)}>{children}</div>;
}

export function Badge({
  tone = "zinc",
  children,
}: {
  tone?: "zinc" | "brand" | "green" | "amber" | "red";
  children: React.ReactNode;
}) {
  const tones = {
    zinc: "bg-zinc-100 text-zinc-700",
    brand: "bg-brand-50 text-brand-700",
    green: "bg-green-100 text-green-800",
    amber: "bg-amber-100 text-amber-800",
    red: "bg-brand-600 text-white",
  };
  return <span className={cx("rounded-md px-2 py-0.5 text-xs font-bold", tones[tone])}>{children}</span>;
}

export function Spinner({ className }: { className?: string }) {
  return (
    <svg className={cx("animate-spin", className ?? "h-6 w-6")} viewBox="0 0 24 24" fill="none">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
    </svg>
  );
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-10 text-zinc-500">
      <Spinner />
      <span className="text-sm">{label}</span>
    </div>
  );
}

export function Empty({ title, body, art }: { title: string; body?: string; art?: ArtKind }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1 p-10 text-center">
      {art && (
        <div className="mb-2">
          <EmptyArt kind={art} />
        </div>
      )}
      <p className="font-bold text-zinc-700">{title}</p>
      {body && <p className="max-w-xs text-sm text-zinc-500">{body}</p>}
    </div>
  );
}

/** The points a mission is worth: solid red so it reads as the reward. */
export function PointsChip({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={cx("inline-block rounded-md bg-brand-600 px-2.5 py-1 text-sm font-black leading-none text-white tabular-nums", className)}>
      {children}
    </span>
  );
}

export function ErrorBox({ children }: { children: React.ReactNode }) {
  return <div className="rounded-md border-l-4 border-brand-600 bg-brand-50 p-3 text-sm text-brand-900">{children}</div>;
}

export function ProgressBar({ value, label }: { value: number; label?: string }) {
  return (
    <div>
      {label && (
        <div className="mb-1 flex justify-between text-xs text-zinc-500">
          <span>{label}</span>
          <span>{Math.round(value)}%</span>
        </div>
      )}
      <div className="h-2 w-full overflow-hidden rounded-md bg-zinc-200">
        <div className="h-full bg-brand-600 transition-all" style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

/** Bottom-of-screen toast. Pass a key that changes to re-show. */
export function Toast({ message, tone = "zinc" }: { message: string | null; tone?: "zinc" | "green" | "red" }) {
  const [dismissed, setDismissed] = useState<string | null>(null);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setDismissed(message), 3000);
    return () => clearTimeout(t);
  }, [message]);
  if (!message || dismissed === message) return null;
  const tones = { zinc: "bg-navy text-white", green: "bg-green-700 text-white", red: "bg-brand-600 text-white" };
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-50 flex justify-center px-4">
      <div className={cx("rounded-md px-5 py-2.5 text-sm font-bold shadow-lg", tones[tone])}>{message}</div>
    </div>
  );
}

/** Simple full-screen sheet / modal. */
export function Sheet({
  open,
  onClose,
  children,
  title,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-navy/70 sm:items-center" onClick={onClose}>
      <div
        className="max-h-[92vh] w-full min-w-0 overflow-y-auto rounded-t-lg bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] wrap-anywhere sm:max-w-lg sm:rounded-md"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-start justify-between gap-2">
          <h2 className="min-w-0 text-lg font-bold">{title}</h2>
          <button onClick={onClose} className="shrink-0 rounded-md p-2 text-zinc-500 hover:bg-zinc-100" aria-label="Close">
            <XIcon className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function TeamDot({ colour, className }: { colour: string; className?: string }) {
  return <span className={cx("inline-block h-3 w-3 shrink-0 rounded-full", className)} style={{ background: colour }} />;
}
