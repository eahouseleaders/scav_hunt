"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useHost } from "@/components/host-context";
import { CopyIcon } from "@/components/icons";
import { errorMessage } from "@/lib/format";
import type { TeamRow } from "@/lib/types";
import { Button, Card, ErrorBox, Input, Label, TeamDot, Toast } from "@/components/ui";

// Colour-blind-safe order (validated with the dataviz palette checker):
// adjacent pairs stay distinct for deutan/protan/tritan viewers and all clear 3:1 on white.
const palette = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];

/** The 8 preset colours, plus a custom colour from the phone or computer's own colour picker. */
function ColourPicker({ value, onChange, label }: { value: string; onChange: (colour: string) => void; label: string }) {
  const current = value.toLowerCase();
  const isCustom = !palette.includes(current);
  const ring = (on: boolean) => `ring-2 ring-offset-2 ${on ? "ring-zinc-900" : "ring-transparent"}`;
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={label}>
      {palette.map((c) => (
        <button
          type="button"
          key={c}
          onClick={() => onChange(c)}
          aria-pressed={current === c}
          aria-label={`Colour ${c}`}
          className={`h-8 w-8 shrink-0 rounded-full ${ring(current === c)}`}
          style={{ background: c }}
        />
      ))}
      {/* The real colour input covers the pill, so tapping it opens the device's picker. */}
      <label
        className={`relative flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-zinc-300 bg-white pl-1 pr-3 text-sm font-semibold text-zinc-700 ${ring(isCustom)}`}
      >
        <span className="h-6 w-6 rounded-full border border-zinc-300" style={{ background: isCustom ? value : "conic-gradient(#ec4647, #f2a600, #008a17, #257de0, #6a4ce2, #ec4647)" }} />
        Custom
        <input
          type="color"
          value={/^#[0-9a-f]{6}$/.test(current) ? current : "#257de0"}
          onChange={(e) => onChange(e.target.value.toLowerCase())}
          aria-label={`${label}: custom colour`}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </label>
    </div>
  );
}

export default function HostTeams() {
  const { identity, event, teams, players, refresh } = useHost();
  const [name, setName] = useState("");
  const [colour, setColour] = useState(palette[teams.length % palette.length]);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Readable copies of the team passwords. Only hosts can read this table. A team whose
  // password was set before the copies existed has no row until a host sets it again.
  const qc = useQueryClient();
  const passwordsKey = ["team-passwords", event.id];
  const passwords = useQuery({
    // The team list is part of the key, so a team added a moment ago gets its password loaded too.
    queryKey: [...passwordsKey, teams.map((t) => t.id).join(",")],
    queryFn: async () => {
      const { data, error } = await identity.supabase
        .from("team_passwords")
        .select("team_id, password")
        .in("team_id", teams.map((t) => t.id));
      if (error) throw error;
      return new Map((data as { team_id: string; password: string }[]).map((r) => [r.team_id, r.password]));
    },
  });
  const refreshPasswords = () => qc.invalidateQueries({ queryKey: passwordsKey });

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { error } = await identity.supabase.rpc("create_team", {
        p_event_id: event.id,
        p_name: name.trim(),
        p_colour: colour,
        p_password: password,
      });
      if (error) throw error;
      setName("");
      setPassword("");
      setColour(palette[(teams.length + 1) % palette.length]);
      refresh();
      void refreshPasswords();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid grid-cols-1 gap-4 p-4 md:grid-cols-[minmax(0,1fr)_320px]">
      <section className="min-w-0 space-y-2">
        {teams.length === 0 && <p className="text-zinc-500">No teams yet. Players can&apos;t join until there is at least one.</p>}
        {teams.map((t) => (
          <TeamCard
            key={t.id}
            team={t}
            members={players.filter((p) => p.team_id === t.id).length}
            onToast={setToast}
            // undefined: not loaded, or the table isn't there yet (migration not applied). null: no copy saved.
            password={passwords.isSuccess ? (passwords.data.get(t.id) ?? null) : undefined}
            onPasswordSet={refreshPasswords}
          />
        ))}
      </section>
      <aside>
        <Card>
          <h2 className="mb-3 font-bold">New team</h2>
          <form onSubmit={create} className="space-y-3">
            <div>
              <Label>Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} required maxLength={40} />
            </div>
            <div>
              <Label>Colour</Label>
              <ColourPicker value={colour} onChange={setColour} label="New team colour" />
            </div>
            <div>
              <Label>Team password (give to the captain)</Label>
              <Input value={password} onChange={(e) => setPassword(e.target.value)} required minLength={4} autoComplete="off" />
            </div>
            {error && <ErrorBox>{error}</ErrorBox>}
            <Button type="submit" className="w-full" loading={busy}>Add team</Button>
          </form>
          <p className="mt-3 text-xs text-zinc-500">Any number of teams; no limit on team size. Everyone needs the team password to join.</p>
        </Card>
      </aside>
      <Toast message={toast} tone="green" />
    </main>
  );
}

function TeamCard({
  team,
  members,
  onToast,
  password,
  onPasswordSet,
}: {
  team: TeamRow;
  members: number;
  onToast: (m: string) => void;
  password: string | null | undefined;
  onPasswordSet: () => void;
}) {
  const { identity, refresh } = useHost();
  const [name, setName] = useState(team.name);
  const [pw, setPw] = useState("");
  const [shown, setShown] = useState(false);
  // The picked colour shows straight away. It only applies while the saved colour is still the
  // one it replaced, so a change from another host (or the save landing) takes over cleanly.
  const [pending, setPending] = useState<{ from: string; to: string } | null>(null);
  const colour = pending && pending.from === team.colour ? pending.to : team.colour;
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
  }, []);

  function recolour(next: string) {
    setError(null);
    setPending({ from: team.colour, to: next });
    // Dragging around a colour picker fires many changes; save once it settles.
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      if (next === team.colour) return;
      const { error } = await identity.supabase.from("teams").update({ colour: next }).eq("id", team.id);
      if (error) {
        setPending(null);
        return setError(errorMessage(error));
      }
      refresh();
      onToast(`${team.name} colour updated`);
    }, 400);
  }
  const [error, setError] = useState<string | null>(null);

  async function rename() {
    if (name.trim() === team.name) return;
    const { error } = await identity.supabase.from("teams").update({ name: name.trim() }).eq("id", team.id);
    if (error) return setError(errorMessage(error));
    refresh();
    onToast("Renamed ");
  }
  async function setPassword(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await identity.supabase.rpc("set_team_password", { p_team_id: team.id, p_password: pw });
    if (error) return setError(errorMessage(error));
    setPw("");
    onPasswordSet();
    onToast("Password updated ");
  }
  async function remove() {
    if (!confirm(`Delete team "${team.name}"? Its ${members} players and submissions are removed.`)) return;
    const { error } = await identity.supabase.from("teams").delete().eq("id", team.id);
    if (error) return setError(errorMessage(error));
    refresh();
  }

  return (
    <Card>
      {/* Phones: the name gets the full first line; the player count and Delete share the next. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <TeamDot colour={colour} className="h-5 w-5 shrink-0" />
        <Input value={name} onChange={(e) => setName(e.target.value)} onBlur={rename} aria-label="Team name" className="min-w-0 flex-1 basis-40 font-semibold sm:max-w-xs" />
        <div className="flex w-full items-center justify-between gap-3 sm:contents">
          <span className="text-sm text-zinc-500">{members} player{members === 1 ? "" : "s"}</span>
          <Button variant="ghost" className="-my-1 px-3 py-2 text-sm text-red-600 sm:ml-auto" onClick={remove}>Delete</Button>
        </div>
      </div>
      <div className="mt-3">
        <p className="mb-2 text-xs font-bold uppercase tracking-wider text-zinc-500">Colour</p>
        <ColourPicker value={colour} onChange={recolour} label={`${team.name} colour`} />
      </div>
      {password !== undefined && (
        <div className="mt-3">
          <p className="mb-1 text-xs font-bold uppercase tracking-wider text-zinc-500">Team password</p>
          {password === null ? (
            <p className="rounded-md bg-zinc-100 px-3 py-2 text-sm text-zinc-600">Not saved. Set it again to see it here.</p>
          ) : (
            <div className="flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-md bg-zinc-100 px-3 py-2 font-mono text-sm" aria-label={shown ? undefined : "Hidden password"}>
                {shown ? password : "•".repeat(Math.min(password.length, 18))}
              </code>
              <Button variant="ghost" className="shrink-0 px-3 py-2 text-sm" onClick={() => setShown((v) => !v)}>
                {shown ? "Hide" : "Show"}
              </Button>
              <Button
                variant="ghost"
                className="shrink-0 px-2 py-2"
                aria-label={`Copy ${team.name} password`}
                onClick={() => navigator.clipboard?.writeText(password).then(() => onToast(`Copied ${team.name} password`))}
              >
                <CopyIcon className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>
      )}
      <form onSubmit={setPassword} className="mt-3 flex flex-col gap-2 sm:flex-row">
        <Input value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New team password" minLength={4} autoComplete="off" className="min-w-0 sm:max-w-xs" />
        <Button type="submit" variant="secondary" className="shrink-0" disabled={pw.length < 4}>Set password</Button>
      </form>
      {error && <div className="mt-2"><ErrorBox>{error}</ErrorBox></div>}
    </Card>
  );
}
