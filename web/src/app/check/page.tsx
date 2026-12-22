import type { Metadata } from "next";
import { Check } from "@/components/check";

export const metadata: Metadata = {
  title: "Add your letter",
  // The letter's text appears on this page; browser page translation would send it to a server.
  other: { google: "notranslate" },
};

export default function Page() {
  return <Check />;
}
