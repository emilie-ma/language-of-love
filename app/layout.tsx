import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Language of Love — Learn Together",
  description:
    "Couples record bite-sized language lessons for each other and practice with personalized drills.",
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
