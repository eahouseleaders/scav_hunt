"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { invalidateEvent, useEventContext } from "@/components/event-context";
import { Button, ErrorBox, Input } from "@/components/ui";
import { errorMessage } from "@/lib/format";
import type { MissionRow, TextAnswerResult } from "@/lib/types";

export function TextSubmit({ mission, onDone }: { mission: MissionRow; onDone: () => void }) {
  const { identity, event } = useEventContext();
  const qc = useQueryClient();
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!answer.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const { data, error } = await identity.supabase.rpc("submit_text_answer", {
        p_mission_id: mission.id,
        p_answer: answer,
      });
      if (error) throw error;
      const r = data as TextAnswerResult;
      if (r === "wrong") {
        setFeedback({ tone: "bad", text: "Not quite. Try again!" });
      } else {
        invalidateEvent(qc, event.id);
        setFeedback({
          tone: "ok",
          text:
            r === "correct"
              ? `Correct! +${mission.points}`
              : r === "accepted"
                ? `Answer saved! +${mission.points}`
                : r === "pending"
                  ? "Submitted for review"
                  : "Your team already completed this one",
        });
        setTimeout(onDone, 900);
      }
    } catch (err) {
      setFeedback({ tone: "bad", text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <Input
        value={answer}
        onChange={(e) => setAnswer(e.target.value)}
        placeholder="Your answer"
        autoComplete="off"
        autoCapitalize="none"
        enterKeyHint="send"
      />
      <Button type="submit" className="w-full" loading={busy} disabled={!answer.trim()}>
        Submit answer
      </Button>
      {feedback && (feedback.tone === "ok" ? (
        <div className="rounded-md bg-green-50 p-3 text-center text-sm font-semibold text-green-700">{feedback.text}</div>
      ) : (
        <ErrorBox>{feedback.text}</ErrorBox>
      ))}
    </form>
  );
}
