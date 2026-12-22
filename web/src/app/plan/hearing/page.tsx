import type { Metadata } from "next";
import { HearingRequest } from "@/components/plan/hearing";

export const metadata: Metadata = {
  title: "Ask for a fair hearing",
  other: { google: "notranslate" },
};

export default function Page() {
  return <HearingRequest />;
}
