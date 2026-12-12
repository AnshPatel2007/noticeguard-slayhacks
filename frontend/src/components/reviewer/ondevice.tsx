"use client";

import { useEffect, useState } from "react";
import { Cpu, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { customPrepare, type NoticeBody, type OnDeviceReplies } from "@/lib/api/reviewer";

/*
 * Chrome's built-in Prompt API (Gemini Nano, desktop Chrome 148+). The model runs on the
 * visitor's device, so their notice text is never sent to an AI service. NoticeGuard's server
 * treats each reply as untrusted and verifies every judgment before it is used.
 */
type Availability = "unavailable" | "downloadable" | "downloading" | "available";
type Session = {
  prompt(input: string, options?: { responseConstraint?: object; signal?: AbortSignal }): Promise<string>;
  clone(): Promise<Session>;
  destroy(): void;
};
type Monitor = { addEventListener(type: "downloadprogress", listener: (event: { loaded: number }) => void): void };
type LanguageModelApi = {
  availability(options?: object): Promise<Availability>;
  create(options?: object): Promise<Session>;
};

const LANGUAGE = {
  expectedInputs: [{ type: "text", languages: ["en"] }],
  expectedOutputs: [{ type: "text", languages: ["en"] }],
};
export const ON_DEVICE_MODEL = "Gemini Nano (Chrome built-in AI)";

export type DeviceRun = {
  /** Availability reported before the run: proves whether a download was needed. */
  before: string;
  /** Time to create the session, including any model download. */
  createMs: number;
  replies: (string | null)[];
  errors: (string | null)[];
  /** Inference time for each notice version, measured in this browser. */
  promptMs: (number | null)[];
};

function api(): LanguageModelApi | undefined {
  return (globalThis as unknown as { LanguageModel?: LanguageModelApi }).LanguageModel;
}

export async function availability(): Promise<Availability | "unsupported"> {
  const model = api();
  if (!model) return "unsupported";
  try {
    return await model.availability(LANGUAGE);
  } catch {
    return "unavailable";
  }
}

/**
 * Run the AI checks for each notice in its own fresh context. Must start from a click.
 * A failure on one notice (for example too long for the model) does not stop the others.
 */
export async function runOnDevice(notices: NoticeBody[], progress: (loaded: number) => void): Promise<DeviceRun> {
  const before = await availability();
  const plan = await customPrepare(notices);
  const model = api();
  if (!model) throw new Error("Chrome's built-in AI is not available in this browser.");
  const started = performance.now();
  const base = await model.create({
    ...LANGUAGE,
    initialPrompts: [{ role: "system", content: plan.prompt }],
    monitor(m: Monitor) { m.addEventListener("downloadprogress", (event) => progress(event.loaded)); },
  });
  const run: DeviceRun = { before, createMs: Math.round(performance.now() - started), replies: [], errors: [], promptMs: [] };
  try {
    for (const payload of plan.payloads) {
      if (payload === null) {
        run.replies.push(null); run.errors.push("Not eligible for AI review."); run.promptMs.push(null);
        continue;
      }
      const session = await base.clone();
      const t0 = performance.now();
      try {
        run.replies.push(await session.prompt(payload, { responseConstraint: plan.response_schema }));
        run.errors.push(null);
      } catch (error) {
        run.replies.push(null); run.errors.push(failure(error));
      } finally {
        run.promptMs.push(Math.round(performance.now() - t0));
        session.destroy();
      }
    }
    return run;
  } finally {
    base.destroy();
  }
}

export function failure(error: unknown) {
  if (error instanceof DOMException && error.name === "QuotaExceededError") {
    return "This notice is too long for the on-device model.";
  }
  if (error instanceof DOMException && error.name === "NotAllowedError") {
    return "Chrome needs a click on the button to start the on-device model.";
  }
  return error instanceof Error ? error.message : "The on-device model could not run.";
}

/**
 * Offers AI checks for a rules-only result, run on this device. `notices` are the versions
 * shown (original first when comparing). `verify` sends the raw replies to the server.
 */
export function OnDeviceAi({ notices, verify }: {
  notices: NoticeBody[];
  verify: (replies: OnDeviceReplies, run: DeviceRun) => Promise<void>;
}) {
  const [state, setState] = useState<Availability | "unsupported" | "checking">("checking");
  const [phase, setPhase] = useState<"idle" | "running" | "verifying">("idle");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    void availability().then((next) => { if (live) setState(next); });
    return () => { live = false; };
  }, []);

  async function start() {
    setError("");
    setPhase("running");
    try {
      const run = await runOnDevice(notices, (loaded) => setProgress(loaded));
      const failed = run.errors.find((e) => e && e !== "Not eligible for AI review.");
      if (failed) setError(failed);
      setPhase("verifying");
      await verify(notices.length === 2
        ? { model: ON_DEVICE_MODEL, original: run.replies[0], revision: run.replies[1] }
        : { model: ON_DEVICE_MODEL, revision: run.replies[0] }, run);
    } catch (caught) {
      setError(failure(caught));
    } finally {
      setPhase("idle");
      setProgress(null);
      setState(await availability());
    }
  }

  if (state === "checking") return null;
  if (state === "unsupported" || state === "unavailable") {
    return <p className="device-ai device-ai-off">
      <Cpu size={15} aria-hidden="true" /> <span>AI checks on your own text run only on your device, using Chrome&apos;s
      built-in AI (desktop Chrome 148 or later on a capable computer). This browser can&apos;t run it, so the reason and
      case-record checks are left for a person. The examples above still show recorded Gemini judgments.</span>
    </p>;
  }
  const busy = phase !== "idle";
  return <div className="device-ai">
    <p><Cpu size={15} aria-hidden="true" /> <span><strong>Run the AI checks on this device.</strong> Chrome&apos;s built-in
      Gemini Nano reads your notice inside this browser; no AI service receives it. To verify the AI&apos;s answers, your
      notice text and the model&apos;s answers are then sent to NoticeGuard&apos;s server, checked in memory and not stored.
      This smaller model was not part of NoticeGuard&apos;s evaluation.</span></p>
    <div className="device-ai-actions">
      <Button onClick={() => void start()} disabled={busy}>
        {busy && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
        {phase === "verifying" ? "Verifying AI judgments…" : busy ? "Running on this device…"
          : state === "available" ? "Run AI checks on this device" : "Download the on-device model and run"}
      </Button>
      {state !== "available" && !busy && <small>One-time download of several GB by Chrome.</small>}
      {progress !== null && progress < 1 && <label className="device-ai-progress">Downloading model
        <progress value={progress} max={1} /></label>}
    </div>
    <p className="sr-only" role="status">{phase === "running" ? "Running AI checks on this device." : phase === "verifying" ? "Verifying AI judgments." : ""}</p>
    {error && <p className="form-hint" role="alert">{error}</p>}
  </div>;
}

/** Evidence that the AI ran here: timings measured in this browser and the model's raw output. */
export function DeviceRunDetails({ run, labels }: { run: DeviceRun; labels: string[] }) {
  const seconds = (ms: number | null) => ms === null ? "n/a" : `${(ms / 1000).toFixed(1)} s`;
  return <details className="device-run">
    <summary>Measured in this browser: model ready in {seconds(run.createMs)} (it was &ldquo;{run.before}&rdquo; before
      the run){labels.map((label, i) => <span key={label}>; {label.toLowerCase()} {run.errors[i] ? "failed" : `took ${seconds(run.promptMs[i])}`}</span>)}</summary>
    {labels.map((label, i) => <div key={label} className="device-run-output">
      <h4>{label}: raw output from the on-device model</h4>
      {run.errors[i] ? <p className="form-hint">{run.errors[i]}</p> : <pre>{run.replies[i]}</pre>}
    </div>)}
  </details>;
}
