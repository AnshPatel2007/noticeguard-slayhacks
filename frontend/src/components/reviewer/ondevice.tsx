"use client";

import { useEffect, useState } from "react";
import { Cpu, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { customPrepare, type DeviceAnswers, type NoticeBody, type OnDeviceReplies } from "@/lib/api/reviewer";
import { checkName } from "./language";

/*
 * Chrome's built-in Prompt API (Gemini Nano, desktop Chrome 148+). The model runs on the
 * visitor's device, so their notice text is never sent to an AI service. The server plans one
 * short question for each check the rules left open (on-device configuration 2); the browser
 * asks them in fresh sessions and returns the raw answers, which the server verifies.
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
export const NOT_ELIGIBLE = "Not eligible for AI review.";

export type DeviceRun = {
  /** Identifies the server's on-device prompts, answer mapping and verifier. */
  configuration: string;
  /** Availability reported before the run: proves whether a download was needed. */
  before: string;
  /** Time to create the session, including any model download. */
  createMs: number;
  /** Per notice version: the raw answer to each question asked. */
  replies: (DeviceAnswers | null)[];
  /** Per notice version: the first failure, if any. */
  errors: (string | null)[];
  /** Per notice version: total inference time, measured in this browser. */
  promptMs: (number | null)[];
  /** Per notice version: inference time for each question. */
  checkMs: (Record<string, number> | null)[];
};

export type Progress = { download?: (loaded: number) => void; step?: (done: number, total: number) => void };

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
 * Ask each notice's questions, each in its own fresh context. Must start from a click.
 * A failure on one question (for example input too long for the model) does not stop the others.
 */
export async function runOnDevice(notices: NoticeBody[], progress: Progress = {}): Promise<DeviceRun> {
  const before = await availability();
  const plan = await customPrepare(notices);
  const model = api();
  if (!model) throw new Error("Chrome's built-in AI is not available in this browser.");
  const started = performance.now();
  const base = await model.create({
    ...LANGUAGE,
    initialPrompts: [{ role: "system", content: plan.prompt }],
    monitor(m: Monitor) { m.addEventListener("downloadprogress", (event) => progress.download?.(event.loaded)); },
  });
  const run: DeviceRun = {
    configuration: plan.configuration, before, createMs: Math.round(performance.now() - started),
    replies: [], errors: [], promptMs: [], checkMs: [],
  };
  const total = plan.notices.reduce((n, questions) => n + (questions?.length ?? 0), 0);
  let done = 0;
  progress.step?.(done, total);
  try {
    for (const questions of plan.notices) {
      if (questions === null) {
        run.replies.push(null); run.errors.push(NOT_ELIGIBLE); run.promptMs.push(null); run.checkMs.push(null);
        continue;
      }
      const answers: DeviceAnswers = {}, times: Record<string, number> = {};
      let error: string | null = null, spent = 0;
      for (const question of questions) {
        const session = await base.clone();
        const t0 = performance.now();
        try {
          answers[question.check] = await session.prompt(question.prompt, { responseConstraint: question.response_schema });
        } catch (caught) {
          error ??= failure(caught);
        } finally {
          times[question.check] = Math.round(performance.now() - t0);
          spent += times[question.check];
          session.destroy();
          progress.step?.(++done, total);
        }
      }
      run.replies.push(answers); run.errors.push(error); run.promptMs.push(spent); run.checkMs.push(times);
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
 * shown (original first when comparing). `verify` sends the raw answers to the server.
 */
export function OnDeviceAi({ notices, verify }: {
  notices: NoticeBody[];
  verify: (replies: OnDeviceReplies, run: DeviceRun) => Promise<void>;
}) {
  const [state, setState] = useState<Availability | "unsupported" | "checking">("checking");
  const [phase, setPhase] = useState<"idle" | "running" | "verifying">("idle");
  const [download, setDownload] = useState<number | null>(null);
  const [step, setStep] = useState<[number, number] | null>(null);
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
      const run = await runOnDevice(notices, {
        download: (loaded) => setDownload(loaded),
        step: (done, total) => setStep([done, total]),
      });
      const failed = run.errors.find((e) => e && e !== NOT_ELIGIBLE);
      if (failed) setError(failed);
      setPhase("verifying");
      await verify(notices.length === 2
        ? { model: ON_DEVICE_MODEL, original: run.replies[0], revision: run.replies[1] }
        : { model: ON_DEVICE_MODEL, revision: run.replies[0] }, run);
    } catch (caught) {
      setError(failure(caught));
    } finally {
      setPhase("idle");
      setDownload(null);
      setStep(null);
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
  const running = phase === "running" && (download === null || download >= 1);
  const label = phase === "verifying" ? "Verifying the AI's answer…"
    : running && step === null ? "Starting the on-device model…"
      : running && step ? `Checking on this device… (${Math.min(step[0] + 1, step[1])} of ${step[1]})`
        : busy ? "Running on this device…"
          : state === "available" ? "Check the reason on this device" : "Download the on-device model and check";
  return <div className="device-ai">
    <p><Cpu size={15} aria-hidden="true" /> <span><strong>Check the stated reason against the case record, on this
      device.</strong> The rules cannot tell whether a reason is the household&apos;s real one. Chrome&apos;s built-in Gemini
      Nano compares them inside this browser; no AI service receives your notice. If it finds a different reason,
      NoticeGuard shows the sentence it cited next to the case record. If it finds a match, a person still confirms it.
      In testing, this small model could not judge vague reasons or contradictions, so those stay with a person. To
      verify its answer, your notice and the answer go to NoticeGuard&apos;s server, are checked in memory and are not
      stored.</span></p>
    <div className="device-ai-actions">
      <Button onClick={() => void start()} disabled={busy}>
        {busy && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
        {label}
      </Button>
      {state !== "available" && !busy && <small>One-time download of several GB by Chrome.</small>}
      {download !== null && download < 1 && <label className="device-ai-progress">Downloading model
        <progress value={download} max={1} /></label>}
    </div>
    <p className="sr-only" role="status">{phase === "running" ? "Checking the reason on this device." : phase === "verifying" ? "Verifying the AI's answer." : ""}</p>
    {error && <p className="form-hint" role="alert">{error}</p>}
  </div>;
}

/** Evidence that the AI ran here: timings measured in this browser and the model's raw answers. */
export function DeviceRunDetails({ run, labels }: { run: DeviceRun; labels: string[] }) {
  const seconds = (ms: number | null) => ms === null ? "n/a" : `${(ms / 1000).toFixed(1)} s`;
  return <details className="device-run">
    <summary>Measured in this browser: model ready in {seconds(run.createMs)} (it was &ldquo;{run.before}&rdquo; before
      the run){labels.map((label, i) => <span key={label}>; {label.toLowerCase()} {run.errors[i] && !run.replies[i]
        ? "failed" : `took ${seconds(run.promptMs[i])}`}</span>)}</summary>
    {labels.map((label, i) => <div key={label} className="device-run-output">
      <h4>{label}: raw answers from the on-device model</h4>
      {run.errors[i] && <p className="form-hint">{run.errors[i]}</p>}
      {run.replies[i] && <dl>{Object.entries(run.replies[i] ?? {}).map(([check, raw]) => <div key={check}>
        <dt>{checkName(check)} <small>{seconds(run.checkMs[i]?.[check] ?? null)}</small></dt>
        <dd><pre>{raw}</pre></dd>
      </div>)}</dl>}
    </div>)}
  </details>;
}
