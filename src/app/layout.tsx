import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { ServiceWorkerRegistrar } from "@/components/service-worker";
import "./globals.css";

const geist = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "LIFE OS",
  description:
    "Personal life management: finance, family, fitness, career, home, travel and goals.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/apple-touch-icon.png",
  },
  // Makes "Add to Home Screen" open full-screen with the app's own name and
  // icon instead of a browser tab.
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "LIFE OS",
  },
  // Next emits the standards-based `mobile-web-app-capable`; older iOS only
  // reads the apple-prefixed name, so both are present.
  other: {
    "apple-mobile-web-app-capable": "yes",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#101c2e",
};

// Runs before paint so the page never flashes the wrong theme.
const themeScript = `
(function () {
  try {
    var stored = localStorage.getItem('life-os-theme');
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    if ((stored || (prefersDark ? 'dark' : 'light')) === 'dark') {
      document.documentElement.classList.add('dark');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={geist.variable}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh antialiased">
        {children}
        <ServiceWorkerRegistrar />
      </body>
    </html>
  );
}
