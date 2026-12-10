import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Chat With Your Documents",
  description: "Upload PDFs and ask questions. Every answer shows where it came from.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="h-full bg-slate-50 text-slate-900">{children}</body>
    </html>
  );
}
