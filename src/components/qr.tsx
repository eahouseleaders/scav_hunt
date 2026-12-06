"use client";

import { useRef, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { cx } from "./ui";
import { Button } from "./ui";
import { CopyIcon, DownloadIcon, ShareIcon } from "./icons";
import { APP_NAME } from "@/lib/brand";

/** The link players open to join: the join page with the code filled in. */
export function joinUrlFor(code: string): string {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return `${origin}/join?code=${encodeURIComponent(code)}`;
}

/**
 * QR code for a URL, navy on white with the EA mark in the middle. Drawn at
 * 512 px and scaled down by CSS so it stays sharp on big screens.
 */
export function JoinQr({ url, className }: { url: string; className?: string }) {
  return (
    <div className={cx("inline-block bg-white p-3", className)}>
      <QRCodeCanvas
        value={url}
        size={512}
        level="H"
        fgColor="#001F30"
        bgColor="#FFFFFF"
        marginSize={0}
        style={{ width: "100%", height: "auto", display: "block" }}
        imageSettings={{ src: "/ea-mark.svg", width: 84, height: 95, excavate: true }}
        aria-label={`QR code to join ${APP_NAME}`}
        role="img"
      />
    </div>
  );
}

/** QR plus the buttons a host needs to hand out the link: copy, share, download. */
export function JoinShare({ code, eventName, onMessage }: { code: string; eventName: string; onMessage?: (m: string) => void }) {
  const url = joinUrlFor(code);
  const wrap = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    onMessage?.("Link copied");
    setTimeout(() => setCopied(false), 2000);
  }

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title: eventName, text: `Join ${eventName} with code ${code}`, url });
      } catch {
        /* cancelled */
      }
    } else {
      await copy();
    }
  }

  function download() {
    const canvas = wrap.current?.querySelector("canvas");
    if (!canvas) return;
    try {
      const a = document.createElement("a");
      a.href = canvas.toDataURL("image/png");
      a.download = `join-${code}.png`;
      a.click();
    } catch {
      onMessage?.("Couldn't save the image. Take a screenshot instead.");
    }
  }

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <div ref={wrap} className="w-40 shrink-0 border border-zinc-300 sm:w-44">
        <JoinQr url={url} className="block" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-mono text-3xl font-black tracking-widest">{code}</p>
        <p className="mt-1 break-all text-sm text-zinc-600">{url}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="secondary" className="px-3 py-2 text-sm" onClick={copy}>
            <CopyIcon className="h-4 w-4" /> {copied ? "Copied" : "Copy link"}
          </Button>
          <Button variant="secondary" className="px-3 py-2 text-sm" onClick={share}>
            <ShareIcon className="h-4 w-4" /> Share
          </Button>
          <Button variant="secondary" className="px-3 py-2 text-sm" onClick={download}>
            <DownloadIcon className="h-4 w-4" /> QR image
          </Button>
        </div>
      </div>
    </div>
  );
}
