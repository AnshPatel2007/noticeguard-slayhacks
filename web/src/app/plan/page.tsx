import type { Metadata } from "next";
import { PlanScreen } from "@/components/plan/plan-screen";

export const metadata: Metadata = {
  title: "Your plan",
  // The letter's text appears on this page; browser page translation would send it to a server.
  other: { google: "notranslate" },
};

export default function Page() {
  return <PlanScreen />;
}
