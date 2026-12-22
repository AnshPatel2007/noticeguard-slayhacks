import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { Providers } from "./providers";

// Atkinson Hyperlegible Next (Braille Institute, SIL OFL 1.1; see ./fonts/OFL.txt). It is served
// from this site, so no font request goes to a third party. The Latin subset covers Spanish.
const atkinson = localFont({
  src: "./fonts/atkinson-hyperlegible-next-latin.woff2",
  variable: "--font-atkinson",
  weight: "200 800",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "NoticeGuard: understand your SNAP or Medicaid letter",
    template: "%s · NoticeGuard",
  },
  description:
    "A test version, not legal advice. Take a photo of your SNAP or Medicaid letter. See what it means, what to do, and by when. Free, no sign-up, and your letter is read in your browser.",
  applicationName: "NoticeGuard",
  referrer: "no-referrer",
  // Phone numbers inside a letter must not become automatic links (a letter could be fake).
  formatDetection: { telephone: false, email: false, address: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0e6b5c",
  colorScheme: "light",
  interactiveWidget: "resizes-content",
};

// Applies the saved language and text size before the first paint (see the Next.js guide
// "preventing flash before hydration"). Reading localStorage can throw in private modes.
const PREFERENCES = `(function(){try{var d=document.documentElement;var l=localStorage.getItem("ng.lang");if(l==="es"||l==="en")d.lang=l;var t=localStorage.getItem("ng.text");if(t==="l"||t==="xl")d.setAttribute("data-text",t)}catch(e){}})()`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={atkinson.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: PREFERENCES }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
