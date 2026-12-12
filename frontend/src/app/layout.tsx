import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "NoticeGuard: check a SNAP denial notice",
  description: "Check a New York SNAP denial notice for missing or wrong information before it goes out, and see what a revision changed.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
