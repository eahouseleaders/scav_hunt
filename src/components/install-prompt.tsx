"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useLocalFlag } from "@/lib/local-flag";
import { SmartphoneIcon, XIcon } from "./icons";
import { Button } from "./ui";

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const noop = () => () => {};
const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent);

/**
 * Suggests adding the app to the home screen. Android and desktop Chrome get a
 * real install button; iPhones get the Share-sheet instructions. Hidden once the
 * app is installed or the player closes it.
 */
export function InstallPrompt() {
  const [dismissed, setDismissed] = useLocalFlag("scav:install-dismissed");
  const standalone = useSyncExternalStore(noop, isStandalone, () => true);
  const ios = useSyncExternalStore(noop, isIos, () => false);
  const [event, setEvent] = useState<InstallEvent | null>(null);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvent(e as InstallEvent);
    };
    const onInstalled = () => setDismissed(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, [setDismissed]);

  if (dismissed || standalone || (!event && !ios)) return null;

  return (
    <div className="mx-4 mt-3 flex items-start gap-3 border border-brand-600 bg-white p-3">
      <SmartphoneIcon className="mt-0.5 h-6 w-6 shrink-0 text-brand-600" />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-bold">Add to your home screen</p>
        <p className="text-zinc-600">
          {event ? "Open the hunt like an app, full screen and one tap away." : "Tap the Share button in Safari, then “Add to Home Screen”."}
        </p>
        {event && (
          <Button
            className="mt-2 px-3 py-1.5 text-sm"
            onClick={async () => {
              await event.prompt();
              const choice = await event.userChoice;
              if (choice.outcome === "accepted") setDismissed(true);
              setEvent(null);
            }}
          >
            Install app
          </Button>
        )}
      </div>
      <button onClick={() => setDismissed(true)} className="p-1 text-zinc-500 hover:text-zinc-800" aria-label="Dismiss">
        <XIcon className="h-5 w-5" />
      </button>
    </div>
  );
}
