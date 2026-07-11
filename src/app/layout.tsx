import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PaperLadder",
  description: "Understand the paper. Capture how you learned it."
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
