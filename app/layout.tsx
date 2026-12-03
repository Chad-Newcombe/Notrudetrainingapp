import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { AccountProvider } from "@/components/account/AccountProvider";
import { BOOT_SCRIPT, BootSplash } from "@/components/shell/BootSplash";
import { BOOT_MARK } from "@/lib/brand/boot-art";
import { EdgeSwipeBack } from "@/components/shell/EdgeSwipeBack";
import { AppThemeProvider } from "@/components/theme/AppThemeProvider";

// Fonts ship in node_modules so builds never fetch from Google (CI failed when that fetch did).
const inter = localFont({ src: "../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2", weight: "100 900", variable: "--font-inter", display: "swap" });
const spaceMono = localFont({ src: [{ path: "../node_modules/@fontsource/space-mono/files/space-mono-latin-400-normal.woff2", weight: "400" }, { path: "../node_modules/@fontsource/space-mono/files/space-mono-latin-700-normal.woff2", weight: "700" }], variable: "--font-space-mono", display: "swap" });
const jost = localFont({ src: [{ path: "../node_modules/@fontsource/jost/files/jost-latin-300-normal.woff2", weight: "300" }, { path: "../node_modules/@fontsource/jost/files/jost-latin-500-normal.woff2", weight: "500" }], variable: "--font-jost", display: "swap" });
// Segment fonts for the display window: the "8" glyph lights every segment, which draws the ghost layer.
const seg7 = localFont({ src: "../node_modules/dseg/fonts/DSEG7-Classic/DSEG7Classic-Regular.woff2", variable: "--font-seg7", display: "swap" });
const seg14 = localFont({ src: "../node_modules/dseg/fonts/DSEG14-Classic/DSEG14Classic-Regular.woff2", variable: "--font-seg14", display: "swap" });
const spaceGrotesk = localFont({ src: [{ path: "../node_modules/@fontsource/space-grotesk/files/space-grotesk-latin-500-normal.woff2", weight: "500" }, { path: "../node_modules/@fontsource/space-grotesk/files/space-grotesk-latin-600-normal.woff2", weight: "600" }], variable: "--font-space-grotesk", display: "swap" });

export const metadata: Metadata = {
  title: "Not Rude Training",
  description: "Empathetic training that meets you where you are.",
  manifest: "/manifest.webmanifest",
  icons: {
    apple: "/icons/icon-192.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Not Rude Training",
  },
};

export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#d9d7d2" }, { media: "(prefers-color-scheme: dark)", color: "#2a2a2c" }],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const previewBuild = process.env.NOTRUDE_PREVIEW_BUILD;

  return (
    <html
      lang="en"
      data-coach="river"
      data-appearance="system"
      className={`${inter.variable} ${spaceGrotesk.variable} ${spaceMono.variable} ${jost.variable} ${seg7.variable} ${seg14.variable}`}
      suppressHydrationWarning // BOOT_SCRIPT adds boot-on before React hydrates
    >
      <body className="antialiased">
        <BootSplash mark={BOOT_MARK} />
        <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
        {/* iOS only shows :active (key travel) when a touch listener exists. */}
        <script dangerouslySetInnerHTML={{ __html: 'document.addEventListener("touchstart",function(){},{passive:true})' }} />
        {previewBuild && (
          <p className="border-b-2 border-black bg-[var(--voltage)] px-3 py-1 text-center font-mono text-xs font-bold text-black">
            Not Rude Training Preview · {previewBuild}
          </p>
        )}
        <div className="app-shell">
          <AccountProvider>
            <AppThemeProvider><EdgeSwipeBack>{children}</EdgeSwipeBack></AppThemeProvider>
          </AccountProvider>
        </div>
      </body>
    </html>
  );
}
