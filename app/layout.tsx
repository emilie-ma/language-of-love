import type { Metadata, Viewport } from "next";
import NativeBootstrap from "./components/NativeBootstrap";
import "./globals.css";

export const metadata: Metadata = {
  title: "Language of Love",
  description:
    "Couples record bite-sized language lessons for each other and practice with personalized drills.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Language of Love",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#F7F7F8",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <NativeBootstrap />
        {children}
      </body>
    </html>
  );
}
