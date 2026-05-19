import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Monke Dating — Language Exchange",
  description:
    "Connect with language partners, practice conversation, and grow together.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
