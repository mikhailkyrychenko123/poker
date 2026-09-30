import type { Metadata } from "next";
import { Kelly_Slab, Roboto_Condensed, Rye } from "next/font/google";
import "./globals.css";

const ui = Roboto_Condensed({
  variable: "--font-ui",
  subsets: ["latin", "cyrillic"],
});

// Slab serif with Cyrillic for Russian headings.
const slab = Kelly_Slab({
  variable: "--font-slab-display",
  weight: "400",
  subsets: ["latin", "cyrillic"],
});

// Wild West poster face; Latin only, used for decorative English lettering.
const western = Rye({
  variable: "--font-western-display",
  weight: "400",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Покер по Теремковски",
  description: "Закрытый покер в ковбойском стиле: техасский холдем для друзей",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ru" className={`${ui.variable} ${slab.variable} ${western.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
