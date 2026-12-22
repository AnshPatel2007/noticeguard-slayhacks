"use client";

import type { ReactNode } from "react";
import { CurrentLetterProvider } from "@/store/current";
import { Footer, Header, TestNotice } from "@/components/shell";
import { OfflineSupport } from "@/components/offline";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <CurrentLetterProvider>
      <OfflineSupport />
      <div className="flex min-h-dvh flex-col">
        <Header />
        <TestNotice />
        <div className="flex-1">{children}</div>
        <Footer />
      </div>
    </CurrentLetterProvider>
  );
}
