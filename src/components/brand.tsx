import Image from "next/image";
import Link from "next/link";
import { APP_NAME } from "@/lib/brand";
import { cx } from "./ui";

/** Engineers Australia logo. `mark` shows the red hexagon only; otherwise the stacked logo with wordmark. */
export function EALogo({ mark, className }: { mark?: boolean; className?: string }) {
  return mark ? (
    <Image src="/ea-mark.svg" alt="Engineers Australia" width={69} height={78} priority className={cx("w-auto", className ?? "h-9")} />
  ) : (
    <Image src="/ea-logo.svg" alt="Engineers Australia" width={87} height={112} priority className={cx("w-auto", className ?? "h-14")} />
  );
}

/** White top bar, as on engineersaustralia.org.au: logo on the left, actions on the right. */
export function BrandBar({ children, href = "/" }: { children?: React.ReactNode; href?: string }) {
  return (
    <div className="border-b border-zinc-200 bg-white">
      <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
        <Link href={href} aria-label={APP_NAME} className="shrink-0">
          <EALogo />
        </Link>
        <span className="ml-auto" />
        {children}
      </div>
    </div>
  );
}

/** The EA site's red angled-bracket motif. Stretches to whatever height it is given. */
export function Bracket({ side, className }: { side: "left" | "right"; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 100"
      preserveAspectRatio="none"
      aria-hidden
      fill="none"
      className={cx("w-5", side === "right" && "-scale-x-100", className)}
    >
      <path d="M22 3 L3 13 V87 L22 97" stroke="#E60000" strokeWidth="5" strokeLinejoin="miter" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Navy hero band with the bracket motif, like the Membership page header. */
export function Hero({
  title,
  subtitle,
  compact,
  children,
}: {
  title: string;
  subtitle?: string;
  compact?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <section className="bg-navy text-white">
      <div className={cx("relative mx-auto flex max-w-5xl flex-col gap-3 px-10 sm:px-16", compact ? "py-7 sm:py-9" : "py-12 sm:py-20")}>
        <Bracket side="left" className="absolute left-3 top-4 h-[calc(100%-2rem)] sm:left-6" />
        <Bracket side="right" className="absolute right-3 top-4 h-[calc(100%-2rem)] sm:right-6" />
        <h1 className={cx("font-bold leading-tight tracking-tight", compact ? "text-3xl sm:text-4xl" : "text-4xl sm:text-6xl")}>{title}</h1>
        {subtitle && <p className={cx("text-white/90", compact ? "text-base" : "text-lg sm:text-xl")}>{subtitle}</p>}
        {children}
      </div>
    </section>
  );
}
