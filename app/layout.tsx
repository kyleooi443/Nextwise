import type { Metadata } from "next";
import { TouchFeedback } from "@/components/touch-feedback";
import "./globals.css";
import "./settings-theme.css";
import "./insights-theme.css";
import "./brand-theme.css";

export const metadata: Metadata = {
  title: "NEXTWISE — Stop planning. Start doing.",
  description: "A calm, adaptive system for deciding what to work on next.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <TouchFeedback />
        {children}
      </body>
    </html>
  );
}
