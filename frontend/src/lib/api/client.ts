import { z } from "zod";

const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  "http://127.0.0.1:8000"
).replace(/\/+$/, "");

const healthSchema = z.object({
  status: z.literal("healthy"),
  service: z.literal("noticeguard-api"),
});

export type HealthResponse = z.infer<typeof healthSchema>;

export async function getHealth(
  signal?: AbortSignal,
): Promise<HealthResponse> {
  return request("/health", healthSchema, { signal });
}

export async function request<T>(
  path: string,
  schema: z.ZodType<T>,
  { signal, body, form }: { signal?: AbortSignal; body?: object; form?: FormData } = {},
): Promise<T> {
  // A free-tier backend sleeps when idle and takes about a minute to wake, so allow 90 s.
  const timeout = AbortSignal.timeout(90_000);

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: body || form ? "POST" : "GET",
    // A FormData body sets its own multipart Content-Type.
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: form ?? (body ? JSON.stringify(body) : undefined),
    cache: "no-store",
    signal: signal
      ? AbortSignal.any([signal, timeout])
      : timeout,
  });

  if (!response.ok) {
    const detail = await response.json().catch(() => null);
    throw new Error(typeof detail?.detail === "string" && response.status < 500
      ? detail.detail
      : `The review service returned HTTP ${response.status}.`);
  }

  return schema.parse(await response.json());
}
