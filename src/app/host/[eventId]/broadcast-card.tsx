"use client";

import { MegaphoneIcon, XIcon } from "@/components/icons";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useHost } from "@/components/host-context";
import { keys, useBroadcasts } from "@/components/event-context";
import { errorMessage, timeAgo } from "@/lib/format";
import { Button, Card, ErrorBox } from "@/components/ui";

/** Send a message to every player's phone (shows under their header). */
export function BroadcastCard({ onSent }: { onSent: () => void }) {
  const { identity, event } = useHost();
  const qc = useQueryClient();
  const list = useBroadcasts(event.id);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { error } = await identity.supabase.from("broadcasts").insert({ event_id: event.id, message: message.trim() });
      if (error) throw error;
      setMessage("");
      qc.invalidateQueries({ queryKey: keys.broadcasts(event.id) });
      onSent();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    await identity.supabase.from("broadcasts").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: keys.broadcasts(event.id) });
  }

  return (
    <Card className="md:col-span-2">
      <h2 className="mb-3 flex items-center gap-2 font-bold"><MegaphoneIcon className="h-5 w-5 text-brand-600" /> Broadcast to players</h2>
      <form onSubmit={send} className="flex gap-2">
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={2}
          maxLength={500}
          placeholder="e.g. Bonus round! Double points on video missions for the next 15 minutes."
          className="flex-1 rounded-md border border-zinc-300 px-4 py-3 outline-none focus:border-navy"
        />
        <Button type="submit" loading={busy} disabled={!message.trim()}>Send</Button>
      </form>
      {error && <div className="mt-2"><ErrorBox>{error}</ErrorBox></div>}
      {list.data && list.data.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm">
          {list.data.slice(0, 5).map((b) => (
            <li key={b.id} className="flex items-start gap-2 text-zinc-600">
              <span className="flex-1 whitespace-pre-wrap">{b.message}</span>
              <span className="shrink-0 text-xs text-zinc-400">{timeAgo(b.created_at)}</span>
              <button onClick={() => remove(b.id)} className="text-xs text-red-500" aria-label="Delete"><XIcon className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
