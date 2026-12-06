import type { ReactNode } from "react";

/** EA red line illustrations for empty states. Pale disc behind, red strokes, navy accents. */
function Art({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 120 96" className="h-24 w-auto" fill="none" aria-hidden>
      <circle cx="60" cy="50" r="40" fill="#FFF2F2" />
      <g stroke="#E60000" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        {children}
      </g>
    </svg>
  );
}

const navy = { stroke: "#001F30" };

export type ArtKind = "missions" | "trophy" | "camera" | "inbox" | "chat" | "oops" | "compass";

export function EmptyArt({ kind }: { kind: ArtKind }) {
  switch (kind) {
    case "missions":
      return (
        <Art>
          <circle cx="56" cy="54" r="26" />
          <circle cx="56" cy="54" r="15" />
          <circle cx="56" cy="54" r="4" fill="#E60000" />
          <path d="M58 52 88 22" {...navy} />
          <path d="M88 22v10M88 22H78" {...navy} />
          <path d="M82 28l8-2M82 28l2-8" {...navy} />
        </Art>
      );
    case "trophy":
      return (
        <Art>
          <path d="M42 24h36v18a18 18 0 0 1-36 0z" />
          <path d="M42 30h-8a6 6 0 0 0 0 12h9M78 30h8a6 6 0 0 1 0 12h-9" />
          <path d="M60 60v12M48 74h24" {...navy} />
          <path d="m54 38 4 4 8-9" {...navy} />
        </Art>
      );
    case "camera":
      return (
        <Art>
          <path d="M36 38h10l4-7h20l4 7h10a4 4 0 0 1 4 4v28a4 4 0 0 1-4 4H36a4 4 0 0 1-4-4V42a4 4 0 0 1 4-4z" />
          <circle cx="60" cy="56" r="11" />
          <circle cx="60" cy="56" r="4" {...navy} />
        </Art>
      );
    case "inbox":
      return (
        <Art>
          <path d="M34 56h16l4 8h12l4-8h16" />
          <path d="M38 40 34 56v16a4 4 0 0 0 4 4h44a4 4 0 0 0 4-4V56L82 40a4 4 0 0 0-3.6-2H41.6A4 4 0 0 0 38 40z" />
          <path d="m52 26 6 6 12-12" {...navy} />
        </Art>
      );
    case "chat":
      return (
        <Art>
          <path d="M34 34a4 4 0 0 1 4-4h44a4 4 0 0 1 4 4v28a4 4 0 0 1-4 4H56l-14 12V66h-4a4 4 0 0 1-4-4z" />
          <path d="M46 44h28M46 54h18" {...navy} />
        </Art>
      );
    case "oops":
      return (
        <Art>
          <circle cx="60" cy="50" r="26" />
          <path d="M50 44v2M70 44v2" {...navy} />
          <path d="M50 64c4-5 16-5 20 0" {...navy} />
          <path d="M26 24l6 6M94 24l-6 6M60 14v8" />
        </Art>
      );
    case "compass":
      return (
        <Art>
          <circle cx="60" cy="50" r="28" />
          <path d="m70 40-6 18-14 2 6-18z" {...navy} />
          <path d="M60 22v4M60 74v4M32 50h4M84 50h4" />
        </Art>
      );
  }
}
