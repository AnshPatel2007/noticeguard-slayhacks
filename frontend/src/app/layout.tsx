import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "NoticeGuard | Notice review",
  description: "Synthetic NY SNAP notice audit and regression review workspace.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
