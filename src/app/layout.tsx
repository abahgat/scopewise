import type { Metadata } from "next";
import { Geist, Instrument_Serif, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-sans",
  subsets: ["latin"],
});

const instrumentSerif = Instrument_Serif({
  variable: "--font-display",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  title: "ScopeWise — Corporate Scope 3 Air Travel Report",
  description:
    "An annual-report-style dashboard for Scope 3 Category 6 business-travel emissions. Synthetic corporate trips, emissions from Google's Travel Impact Model.",
  openGraph: {
    title: "ScopeWise — Corporate Scope 3 Air Travel Report",
    description:
      "Synthetic corporate trips, real emissions. Powered by Google's Travel Impact Model.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${instrumentSerif.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-paper text-ink selection:bg-moss/20">
        {children}
      </body>
    </html>
  );
}
