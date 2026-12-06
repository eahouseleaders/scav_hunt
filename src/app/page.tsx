import Link from "next/link";
import { Show, SignInButton, UserButton } from "@clerk/nextjs";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-6 text-center">
      <h1 className="text-4xl font-bold">Scav Hunt</h1>
      <p className="text-zinc-500">Phase 0 placeholder. The join flow arrives in Phase 1.</p>
      <Show when="signed-out">
        <SignInButton mode="modal">
          <button className="rounded-full bg-black px-6 py-3 text-white">Sign in</button>
        </SignInButton>
      </Show>
      <Show when="signed-in">
        <UserButton />
      </Show>
      <Link href="/join" className="underline">Join an event</Link>
    </main>
  );
}
