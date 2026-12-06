"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "./ui";

const tabs = [
  { slug: "missions", label: "Missions", icon: "🎯" },
  { slug: "feed", label: "Feed", icon: "📸" },
  { slug: "leaderboard", label: "Ranks", icon: "🏆" },
  { slug: "me", label: "Me", icon: "🙂" },
];

export function TabBar({ eventId }: { eventId: string }) {
  const path = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <ul className="mx-auto flex max-w-lg">
        {tabs.map((t) => {
          const href = `/e/${eventId}/${t.slug}`;
          const active = path.startsWith(href);
          return (
            <li key={t.slug} className="flex-1">
              <Link
                href={href}
                className={cx(
                  "-mt-px flex flex-col items-center gap-0.5 border-t-2 py-2 text-xs font-semibold",
                  active ? "border-brand-600 text-brand-600" : "border-transparent text-zinc-500",
                )}
              >
                <span className="text-xl leading-none">{t.icon}</span>
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
