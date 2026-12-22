import type { Metadata } from "next";
import { About } from "@/components/content";

export const metadata: Metadata = { title: "How it works" };

export default function Page() {
  return <About />;
}
