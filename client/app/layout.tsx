import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Inter, Montserrat } from "next/font/google";
import "./globals.css";
import { PwaRegister } from "./pwa-register";
import { restoreTheme } from "./ui/theme";
import { UiProviders } from "./ui/ui-providers";
import { PlatformShell } from "./ui/platform-shell";

const inter = Inter({ variable: "--font-inter", preload: false });
const montserrat = Montserrat({ variable: "--font-montserrat", preload: false });

export const metadata: Metadata = {
  title: "Chessdosh — O‘ynang va o‘rganing",
  description: "Shaxmat o‘ynash, o‘rganish va do‘stlar bilan musobaqalashish maydoni.",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: "#111713",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="uz"
      data-theme="dark"
      suppressHydrationWarning
      className={`${inter.variable} ${montserrat.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: restoreTheme }} />
      </head>
      <body className="min-h-full flex flex-col">
        <PwaRegister />
        <Suspense fallback={<div className="game-loading">Chessdosh yuklanmoqda…</div>}>
          <UiProviders>
            <PlatformShell>{children}</PlatformShell>
          </UiProviders>
        </Suspense>
      </body>
    </html>
  );
}
