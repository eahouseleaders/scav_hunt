import Link from "next/link";
import { SUPPORT_LINE } from "@/lib/format";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-5xl">🧭</p>
      <h1 className="text-2xl font-bold">That page doesn&apos;t exist</h1>
      <p className="text-zinc-600">Check the link you were given. {SUPPORT_LINE}</p>
      <Link href="/" className="bg-brand-600 px-5 py-3 font-semibold text-white">Home</Link>
    </main>
  );
}
