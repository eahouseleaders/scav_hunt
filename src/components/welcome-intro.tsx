"use client";

import { useState } from "react";
import { useLocalFlag } from "@/lib/local-flag";
import { APP_NAME } from "@/lib/brand";
import { Bracket } from "./brand";
import { FeedIcon, TargetIcon, TrophyIcon, UsersIcon } from "./icons";
import { Button, cx } from "./ui";

const cards = [
  {
    Icon: TargetIcon,
    title: "Complete missions",
    body: "Pick a mission, then snap a photo, record a short video or type an answer. Every mission earns points.",
  },
  {
    Icon: UsersIcon,
    title: "Play as a team",
    body: "Your whole team shares one score. When a teammate completes a mission, it counts for all of you.",
  },
  {
    Icon: FeedIcon,
    title: "Watch the feed",
    body: "See what other teams are posting and like the best ones. Double-tap a photo to like it.",
  },
  {
    Icon: TrophyIcon,
    title: "Climb the ranks",
    body: "The leaderboard updates live. Keep an eye on it and see who takes the lead.",
  },
];

/** Four quick cards shown once per phone, the first time a player opens a hunt. */
export function WelcomeIntro({ eventId }: { eventId: string }) {
  const [seen, setSeen] = useLocalFlag(`scav:welcomed:${eventId}`);
  const [i, setI] = useState(0);
  if (seen) return null;

  const last = i === cards.length - 1;
  const { Icon, title, body } = cards[i];
  return (
    <div className="fixed inset-0 z-[55] flex flex-col bg-navy text-white" role="dialog" aria-modal="true" aria-label="Welcome">
      <div className="flex items-center justify-between px-5 pt-5">
        <span className="text-xs font-bold uppercase tracking-wider text-white/70">{APP_NAME}</span>
        <button onClick={() => setSeen(true)} className="px-2 py-1 text-sm font-bold text-white/80 hover:text-white">
          Skip
        </button>
      </div>

      <div className="relative mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-6 px-12 text-center">
        <Bracket side="left" className="absolute left-3 top-[18%] h-[64%]" />
        <Bracket side="right" className="absolute right-3 top-[18%] h-[64%]" />
        <div className="flex h-24 w-24 items-center justify-center bg-brand-600">
          <Icon className="h-12 w-12" strokeWidth={1.5} />
        </div>
        <h2 key={i} className="text-3xl font-bold">
          {title}
        </h2>
        <p className="text-lg text-white/90">{body}</p>
      </div>

      <div className="mx-auto flex w-full max-w-md flex-col items-center gap-4 px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        <div className="flex gap-2" aria-hidden>
          {cards.map((_, n) => (
            <span key={n} className={cx("h-1.5 w-6", n === i ? "bg-brand-600" : "bg-white/30")} />
          ))}
        </div>
        <Button className="w-full py-4 text-lg" onClick={() => (last ? setSeen(true) : setI(i + 1))}>
          {last ? "Let's go" : "Next"}
        </Button>
      </div>
    </div>
  );
}
