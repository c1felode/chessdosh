import type { Metadata, Viewport } from "next";
import { Inter, Montserrat } from "next/font/google";
import "./globals.css";
import { PwaRegister } from "./pwa-register";
import { restoreTheme } from "./ui/theme";
import { UiProviders } from "./ui/ui-providers";
import { PlatformShell } from "./ui/platform-shell";

const inter = Inter({ variable: "--font-inter", subsets: ["latin", "latin-ext", "cyrillic"] });
const montserrat = Montserrat({ variable: "--font-montserrat", subsets: ["latin", "latin-ext", "cyrillic"] });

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
        <UiProviders><PlatformShell>{children}</PlatformShell></UiProviders>
      </body>
    </html>
  );
}
