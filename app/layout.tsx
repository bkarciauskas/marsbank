import type { Metadata } from "next";
import Script from "next/script";
import "@fontsource-variable/hanken-grotesk";
import "@fontsource/saira/400.css";
import "@fontsource/saira/600.css";
import "@fontsource/saira-extra-condensed/600.css";
import "@fontsource/saira-extra-condensed/700.css";
import { themeInitScript } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Mars Bank",
    template: "%s | Mars Bank",
  },
  description:
    "Mars-local banking for residents, habitats and enterprises, measured in model tokens.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html data-scroll-behavior="smooth" data-theme="dark" lang="en" suppressHydrationWarning>
      <body>
        <Script id="marsbank-theme" strategy="beforeInteractive">
          {themeInitScript}
        </Script>
        {children}
      </body>
    </html>
  );
}
