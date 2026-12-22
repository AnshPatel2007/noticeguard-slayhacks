import type { Metadata } from "next";
import { Examples } from "@/components/examples";

export const metadata: Metadata = { title: "Try an example" };

export default function Page() {
  return <Examples />;
}
