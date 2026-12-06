import { SUPPORT_LINE } from "@/lib/format";
import { LinkButton } from "@/components/ui";
import { EmptyArt } from "@/components/illustrations";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <EmptyArt kind="compass" />
      <h1 className="text-2xl font-bold">That page doesn&apos;t exist</h1>
      <p className="text-zinc-600">Check the link you were given. {SUPPORT_LINE}</p>
      <LinkButton href="/">Home</LinkButton>
    </main>
  );
}
