"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "./ui";
import { FeedIcon, TargetIcon, TrophyIcon, UserIcon } from "./icons";

const tabs = [
  { slug: "missions", label: "Missions", Icon: TargetIcon },
  { slug: "feed", label: "Feed", Icon: FeedIcon },
  { slug: "leaderboard", label: "Ranks", Icon: TrophyIcon },
  { slug: "me", label: "Me", Icon: UserIcon },
];

export function TabBar({ eventId }: { eventId: string }) {
  const path = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <ul className="mx-auto flex max-w-lg md:max-w-3xl">
        {tabs.map(({ slug, label, Icon }) => {
          const href = `/e/${eventId}/${slug}`;
          const active = path.startsWith(href);
          return (
            <li key={slug} className="flex-1">
              <Link
                href={href}
                className={cx(
                  "-mt-px flex flex-col items-center gap-1 border-t-2 py-2 text-xs font-semibold",
                  active ? "border-brand-600 text-brand-600" : "border-transparent text-zinc-500",
                )}
              >
                <Icon className="h-6 w-6" strokeWidth={active ? 2.25 : 1.75} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
