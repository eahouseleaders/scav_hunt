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
      className={cx(!/(^|\s)(\w+:)?w-/.test(className ?? "") && "w-5", side === "right" && "-scale-x-100", className)}
    >
      <path d="M22 3 L3 13 V87 L22 97" stroke="#E60000" strokeWidth="5" strokeLinejoin="miter" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/**
 * Navy hero band, like the Membership page header. With `image`, the photo sits
 * on the right and the red brackets frame it, as on engineersaustralia.org.au.
 */
export function Hero({
  title,
  subtitle,
  compact,
  image,
  children,
}: {
  title: string;
  subtitle?: string;
  compact?: boolean;
  image?: string | null;
  children?: React.ReactNode;
}) {
  const heading = (
    <>
      <h1 className={cx("font-bold leading-tight tracking-tight", compact ? "text-3xl sm:text-4xl" : "text-4xl sm:text-6xl")}>{title}</h1>
      {subtitle && <p className={cx("text-white/90", compact ? "text-base" : "text-lg sm:text-xl")}>{subtitle}</p>}
      {children}
    </>
  );

  if (image) {
    return (
      <section className="bg-navy text-white">
        <div className="mx-auto grid max-w-5xl grid-cols-1 sm:grid-cols-2">
          <div className={cx("flex flex-col justify-center gap-3 px-6 sm:px-10", compact ? "py-7 sm:py-10" : "py-12 sm:py-20")}>{heading}</div>
          <div className="relative h-44 sm:h-auto sm:min-h-56">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image} alt="" className="absolute inset-0 h-full w-full object-cover" />
            <Bracket side="left" className="absolute bottom-[14%] left-[12%] top-[14%] h-[72%] w-4 sm:w-6" />
            <Bracket side="right" className="absolute bottom-[14%] right-[12%] top-[14%] h-[72%] w-4 sm:w-6" />
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="bg-navy text-white">
      <div className={cx("relative mx-auto flex max-w-5xl flex-col gap-3 px-10 sm:px-16", compact ? "py-7 sm:py-9" : "py-12 sm:py-20")}>
        <Bracket side="left" className="absolute left-3 top-4 h-[calc(100%-2rem)] sm:left-6" />
        <Bracket side="right" className="absolute right-3 top-4 h-[calc(100%-2rem)] sm:right-6" />
        {heading}
      </div>
    </section>
  );
}
