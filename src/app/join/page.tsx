"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { SignInButton, useUser } from "@clerk/nextjs";
import { useIdentity, getGuestSupabase } from "@/lib/supabase/client";
import { getSavedDisplayName, setLastEventId, setSavedDisplayName } from "@/lib/session";
import { errorMessage } from "@/lib/format";
import type { JoinResult, PublicEvent } from "@/lib/types";
import { Button, Card, ErrorBox, Input, Label, TeamDot, cx } from "@/components/ui";
import { JoinSkeleton } from "@/components/skeletons";
import { BrandBar, Hero } from "@/components/brand";

/**
 * Join flow: code → sign in or guest → name → team + team password.
 * Everyone needs the team password (see the plan's Decisions table).
 */
export default function JoinPage() {
  return (
    <Suspense fallback={<JoinSkeleton />}>
      <Join />
    </Suspense>
  );
}

function Join() {
  const router = useRouter();
  const params = useSearchParams();
  const identity = useIdentity();
  const { user } = useUser();

  const [code, setCode] = useState(params.get("code")?.toUpperCase() ?? "");
  const [event, setEvent] = useState<PublicEvent | null>(null);
  // null = untouched; falls back to the Clerk name or the last name used on this phone.
  const [typedName, setTypedName] = useState<string | null>(null);
  const name = typedName ?? user?.firstName ?? user?.username ?? getSavedDisplayName();
  const [teamId, setTeamId] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Auto-look-up when arriving with ?code=
  useEffect(() => {
    if (params.get("code") && !event) lookup(params.get("code")!);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function lookup(c: string) {
    setBusy(true);
    setError(null);
    try {
      const { data, error } = await getGuestSupabase().rpc("find_event_by_code", { p_code: c });
      if (error) throw error;
      if (!data) {
        setError("No event with that code. Check it and try again.");
        return;
      }
      const ev = data as PublicEvent;
      if (ev.status === "ended") {
        setError("That event has ended.");
        return;
      }
      setEvent(ev);
      if (ev.teams.length === 1) setTeamId(ev.teams[0].id);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function continueAsGuest() {
    setBusy(true);
    setError(null);
    try {
      const { error } = await getGuestSupabase().auth.signInAnonymously();
      if (error) throw error;
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function join(e: React.FormEvent) {
    e.preventDefault();
    if (!event || !teamId) return;
    setBusy(true);
    setError(null);
    try {
      const { data, error } = await identity.supabase.rpc("join_team", {
        p_event_id: event.id,
        p_team_id: teamId,
        p_password: password,
        p_display_name: name.trim(),
      });
      if (error) throw error;
      const r = data as JoinResult;
      if (r === "wrong_password") return setError("Wrong team password. Ask your team captain.");
      if (r === "too_many_attempts") return setError("Too many tries. Wait a minute and try again.");
      setSavedDisplayName(name.trim());
      setLastEventId(event.id);
      router.replace(`/e/${event.id}/missions`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  // Step 1: code
  if (!event) {
    return (
      <Shell title="Join a hunt">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            lookup(code);
          }}
          className="space-y-4"
        >
          <div>
            <Label>Event code</Label>
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
              placeholder="e.g. TEST2026"
              autoCapitalize="characters"
              autoComplete="off"
              className="text-center font-mono text-2xl tracking-widest"
              maxLength={12}
            />
          </div>
          {error && <ErrorBox>{error}</ErrorBox>}
          <Button type="submit" className="w-full" loading={busy} disabled={code.length < 4}>
            Find event
          </Button>
        </form>
      </Shell>
    );
  }

  // Step 2: identity
  if (identity.kind === "loading") return <JoinSkeleton />;
  if (identity.kind === "none") {
    return (
      <Shell title={event.name} subtitle="How do you want to play?">
        <div className="space-y-3">
          <SignInButton mode="modal">
            <Button className="w-full">Sign in (email or Google)</Button>
          </SignInButton>
          <Button variant="secondary" className="w-full" loading={busy} onClick={continueAsGuest}>
            Continue as guest
          </Button>
          <p className="text-center text-xs text-zinc-500">
            Signing in lets you switch phones. As a guest, this phone is your login.
          </p>
          {error && <ErrorBox>{error}</ErrorBox>}
        </div>
      </Shell>
    );
  }

  // Step 3: name + team + password
  return (
    <Shell title={event.name} subtitle="Pick your team">
      <form onSubmit={join} className="space-y-4">
        <div>
          <Label>Your name</Label>
          <Input value={name} onChange={(e) => setTypedName(e.target.value)} placeholder="Shown on your submissions" maxLength={40} required />
        </div>
        <div>
          <Label>Team</Label>
          <div className="grid grid-cols-1 gap-2">
            {event.teams.map((t) => (
              <button
                type="button"
                key={t.id}
                onClick={() => setTeamId(t.id)}
                className={cx(
                  "flex items-center gap-3 rounded-md border-2 px-4 py-3 text-left font-semibold",
                  teamId === t.id ? "border-brand-600 bg-brand-50" : "border-zinc-200 bg-white",
                )}
              >
                <TeamDot colour={t.colour} className="h-4 w-4" />
                {t.name}
              </button>
            ))}
            {event.teams.length === 0 && <p className="text-sm text-zinc-500">The host hasn&apos;t created teams yet.</p>}
          </div>
        </div>
        <div>
          <Label>Team password</Label>
          <Input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="From your team captain"
            autoComplete="off"
            required
          />
        </div>
        {error && <ErrorBox>{error}</ErrorBox>}
        <Button type="submit" className="w-full py-4 text-lg" loading={busy} disabled={!teamId || !name.trim() || !password}>
          Join team
        </Button>
        <button type="button" className="w-full text-sm text-zinc-500 underline" onClick={() => setEvent(null)}>
          Different event code
        </button>
      </form>
    </Shell>
  );
}

function Shell({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <main className="flex flex-1 flex-col">
      <BrandBar />
      <Hero title={title} subtitle={subtitle} compact />
      <div className="mx-auto w-full max-w-lg p-5">
        <Card>{children}</Card>
      </div>
    </main>
  );
}
