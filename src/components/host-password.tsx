"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Identity } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/format";
import { Button, Card, ErrorBox, Input, Label } from "./ui";
import { CopyIcon, LockIcon } from "./icons";

/** Hosts can see the shared host password and change it for everyone who becomes a host later. */
export function HostPasswordCard({ identity, className }: { identity: Identity; className?: string }) {
  const qc = useQueryClient();
  const key = ["host-password", identity.uid];
  const current = useQuery({
    queryKey: key,
    enabled: identity.kind === "clerk",
    queryFn: async () => {
      const { data, error } = await identity.supabase.rpc("get_host_password");
      if (error) throw error;
      return data as string;
    },
  });
  const [shown, setShown] = useState(false);
  const [editing, setEditing] = useState(false);
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const { error } = await identity.supabase.rpc("set_host_password", { p_password: next });
      if (error) throw error;
      await qc.invalidateQueries({ queryKey: key });
      setEditing(false);
      setNext("");
      setNote("Host password changed. Anyone becoming a host from now on needs the new one.");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className={className}>
      <h2 className="mb-1 flex items-center gap-2 font-bold">
        <LockIcon className="h-5 w-5 text-brand-600" /> Host password
      </h2>
      <p className="mb-3 text-sm text-zinc-500">Share this only with people who should run hunts. Existing hosts keep access if it changes.</p>
      {current.isError ? (
        <ErrorBox>{errorMessage(current.error)}</ErrorBox>
      ) : (
        <div className="flex items-center gap-2">
          <code className="min-w-0 flex-1 truncate rounded-md bg-zinc-100 px-3 py-2 font-mono text-sm">
            {current.data ? (shown ? current.data : "•".repeat(Math.min(current.data.length, 18))) : "…"}
          </code>
          <Button variant="ghost" className="px-3 py-2 text-sm" onClick={() => setShown((v) => !v)} disabled={!current.data}>
            {shown ? "Hide" : "Show"}
          </Button>
          <Button
            variant="ghost"
            className="px-2 py-2"
            aria-label="Copy host password"
            disabled={!current.data}
            onClick={() => current.data && navigator.clipboard?.writeText(current.data).then(() => setNote("Copied"))}
          >
            <CopyIcon className="h-4 w-4" />
          </Button>
        </div>
      )}
      {editing ? (
        <form onSubmit={save} className="mt-3 space-y-2">
          <Label>New host password</Label>
          <Input value={next} onChange={(e) => setNext(e.target.value)} minLength={8} autoComplete="off" required />
          <div className="flex gap-2">
            <Button type="submit" className="flex-1 py-2 text-sm" loading={busy} disabled={next.trim().length < 8}>Save</Button>
            <Button type="button" variant="ghost" className="py-2 text-sm" onClick={() => setEditing(false)}>Cancel</Button>
          </div>
        </form>
      ) : (
        <Button variant="secondary" className="mt-3 w-full py-2 text-sm" onClick={() => { setEditing(true); setNote(null); }}>
          Change host password
        </Button>
      )}
      {note && <p className="mt-2 text-sm text-green-700">{note}</p>}
      {error && <div className="mt-2"><ErrorBox>{error}</ErrorBox></div>}
    </Card>
  );
}

/**
 * Shown to a signed-in user who isn't a host yet.
 * `plain` drops the card and heading, for use inside a sheet that has its own title.
 */
export function BecomeHost({ identity, onDone, plain }: { identity: Identity; onDone: () => void; plain?: boolean }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { data, error } = await identity.supabase.rpc("become_host", { p_password: password });
      if (error) throw error;
      if (data === "wrong_password") return setError("That isn't the host password.");
      if (data === "too_many_attempts") return setError("Too many tries. Wait a minute and try again.");
      if (data === "sign_in_required") return setError("Sign in with your account first.");
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const body = (
    <>
      <p className="mb-4 text-sm text-zinc-600">Hosts create hunts, review submissions and manage teams. Enter the host password to continue.</p>
      <form onSubmit={submit} className="space-y-3">
        <div>
          <Label>Host password</Label>
          <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="off" required autoFocus />
        </div>
        {error && <ErrorBox>{error}</ErrorBox>}
        <Button type="submit" className="w-full" loading={busy} disabled={!password}>Unlock hosting</Button>
      </form>
    </>
  );
  if (plain) return body;
  return (
    <Card className="mx-auto w-full max-w-md">
      <h1 className="mb-1 flex items-center gap-2 text-xl font-black">
        <LockIcon className="h-5 w-5 text-brand-600" /> Become a host
      </h1>
      {body}
    </Card>
  );
}
