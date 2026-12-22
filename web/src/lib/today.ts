"use client";

import { useEffect, useState } from "react";

/**
 * Today's date on this device, as YYYY-MM-DD. It is set after the page loads (never during the
 * build), so countdowns are always counted from the person's own today. Tests fix the clock in
 * the browser; the app reads nothing from the address bar.
 */
export function useToday(): string | null {
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => {
    const now = new Date();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the device date is only known in the browser
    setToday(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`);
  }, []);
  return today;
}
