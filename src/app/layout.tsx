import type { Metadata, Viewport } from "next";
import { Lato, Space_Grotesk } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import { Providers } from "@/components/providers";
import { APP_NAME, APP_SHORT_NAME, APP_TAGLINE, EA_NAVY } from "@/lib/brand";
import "./globals.css";

// Engineers Australia's web fonts: Lato for text, Space Grotesk for headings.
const lato = Lato({
  variable: "--font-lato",
  subsets: ["latin"],
  weight: ["400", "700", "900"],
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: APP_NAME,
  description: APP_TAGLINE,
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon-192.png", apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, statusBarStyle: "default", title: APP_SHORT_NAME },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: EA_NAVY,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <ClerkProvider>
      <html lang="en" className={`${lato.variable} ${spaceGrotesk.variable} h-full antialiased`}>
        <head>
          {/* Every screen talks to Supabase straight away; opening the connection early saves a round trip on phones. */}
          {process.env.NEXT_PUBLIC_SUPABASE_URL && <link rel="preconnect" href={process.env.NEXT_PUBLIC_SUPABASE_URL} crossOrigin="anonymous" />}
        </head>
        <body className="min-h-full flex flex-col bg-white text-zinc-900">
          <Providers>{children}</Providers>
        </body>
      </html>
    </ClerkProvider>
  );
}
