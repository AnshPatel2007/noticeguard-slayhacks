"use client";

import { useEffect, useState } from "react";
import { getHealth } from "@/lib/api/client";

type ConnectionState = "checking" | "connected" | "disconnected";

export function ConnectionStatus() {
  const [status, setStatus] =
    useState<ConnectionState>("checking");

  useEffect(() => {
    const controller = new AbortController();

    getHealth(controller.signal)
      .then(() => {
        if (!controller.signal.aborted) {
          setStatus("connected");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setStatus("disconnected");
        }
      });

    return () => controller.abort();
  }, []);

  const labels = {
    checking: "Checking connection...",
    connected: "Backend connected",
    disconnected: "Backend unavailable",
  };

  const colors = {
    checking: "bg-amber-500",
    connected: "bg-green-500",
    disconnected: "bg-red-500",
  };

  return (
    <div className="rounded-xl border p-5">
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className={`size-3 rounded-full ${colors[status]}`}
        />
        <span role="status" className="font-medium">
          {labels[status]}
        </span>
      </div>

      <p className="mt-3 text-sm text-muted-foreground">
        {status === "connected"
          ? "FastAPI returned a valid health response."
          : status === "disconnected"
            ? "Start the backend server and refresh this page."
            : "Verifying the NoticeGuard API."}
      </p>
    </div>
  );
}
