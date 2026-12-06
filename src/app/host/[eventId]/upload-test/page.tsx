"use client";

import { useEffect, useRef, useState } from "react";
import { compressPhoto } from "@/lib/media/photo";
import { canTranscode, compressVideo } from "@/lib/media/video";
import { errorMessage, formatBytes } from "@/lib/format";
import { Button, Card, ErrorBox, ProgressBar } from "@/components/ui";

interface Result {
  kind: "photo" | "video";
  inBytes: number;
  outBytes: number;
  thumbBytes: number;
  ms: number;
  note?: string;
}

/**
 * Host-only tuning page (idea from scavhunt): runs a sample photo or video
 * through the real compression pipeline on whatever phone opens it and
 * reports the time taken and output size. Nothing is uploaded.
 */
export default function UploadTest() {
  const photoRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [results, setResults] = useState<Result[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [wc, setWc] = useState<string>("checking…");

  useEffect(() => {
    canTranscode().then((ok) => setWc(ok ? "yes (hardware H.264)" : "no (in-app recording only)"));
  }, []);

  async function runPhoto(f: File) {
    setError(null);
    setProgress(0);
    const t0 = performance.now();
    try {
      const c = await compressPhoto(f, setProgress);
      setResults((r) => [
        { kind: "photo", inBytes: f.size, outBytes: c.full.size, thumbBytes: c.thumb.size, ms: performance.now() - t0, note: `${c.width}×${c.height}` },
        ...r,
      ]);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setProgress(null);
    }
  }

  async function runVideo(f: File) {
    setError(null);
    setProgress(0);
    const t0 = performance.now();
    try {
      const c = await compressVideo(f, setProgress);
      setResults((r) => [
        { kind: "video", inBytes: f.size, outBytes: c.video.size, thumbBytes: c.poster.size, ms: performance.now() - t0, note: `${c.durationS.toFixed(1)} s` },
        ...r,
      ]);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setProgress(null);
    }
  }

  return (
    <main className="space-y-4 p-4">
      <Card>
        <h2 className="font-bold">Compression test</h2>
        <p className="mt-1 text-sm text-zinc-600">
          Open this page on a phone. It compresses a sample photo or video exactly as players&apos; phones will, and reports the result. Nothing is uploaded.
        </p>
        <p className="mt-2 text-sm">WebCodecs video transcoding on this device: <b>{wc}</b></p>
        <p className="text-sm">User agent: <span className="break-all text-xs text-zinc-500">{typeof navigator !== "undefined" ? navigator.userAgent : ""}</span></p>
        <input ref={photoRef} type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && runPhoto(e.target.files[0])} />
        <input ref={videoRef} type="file" accept="video/*" className="hidden" onChange={(e) => e.target.files?.[0] && runVideo(e.target.files[0])} />
        <div className="mt-3 flex gap-2">
          <Button onClick={() => photoRef.current?.click()} disabled={progress !== null}>Test a photo</Button>
          <Button variant="secondary" onClick={() => videoRef.current?.click()} disabled={progress !== null}>Test a video</Button>
        </div>
        {progress !== null && <div className="mt-3"><ProgressBar value={progress} label="Compressing" /></div>}
        {error && <div className="mt-3"><ErrorBox>{error}</ErrorBox></div>}
      </Card>
      {results.length > 0 && (
        <Card>
          <table className="w-full text-sm">
            <thead className="text-left text-zinc-500">
              <tr><th>Type</th><th>In</th><th>Out</th><th>Thumb</th><th>Time</th><th>Note</th></tr>
            </thead>
            <tbody>
              {results.map((r, i) => (
                <tr key={i} className="border-t border-zinc-100">
                  <td className="py-1">{r.kind}</td>
                  <td>{formatBytes(r.inBytes)}</td>
                  <td className="font-semibold">{formatBytes(r.outBytes)} <span className="text-zinc-400">({Math.round((r.outBytes / r.inBytes) * 100)}%)</span></td>
                  <td>{formatBytes(r.thumbBytes)}</td>
                  <td>{(r.ms / 1000).toFixed(1)} s</td>
                  <td className="text-zinc-500">{r.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-zinc-500">Targets: photos ~300 KB, videos ~4 MB for 20 s. Tune in src/lib/media/*.ts.</p>
        </Card>
      )}
    </main>
  );
}
