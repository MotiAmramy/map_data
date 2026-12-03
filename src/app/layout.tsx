import type { Metadata } from "next";
import { Heebo } from "next/font/google";
import { Providers } from "@/components/Providers";
import { cn } from "@/lib/utils";
import "./globals.css";

const heebo = Heebo({
  variable: "--font-sans",
  subsets: ["hebrew", "latin"],
});

export const metadata: Metadata = {
  title: "מפת ישויות",
  description: "מערכת לניהול ומחקר של ישויות מרחביות על מפה אינטראקטיבית",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="he" dir="rtl" className={cn("h-full antialiased font-sans", heebo.variable)}>
      <body className="min-h-full flex flex-col">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
