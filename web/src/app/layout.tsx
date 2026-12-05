import type { Metadata } from "next"
import { Geist_Mono, Wix_Madefor_Display, Wix_Madefor_Text } from "next/font/google"
import "./globals.css"
import { ScrollReveal } from "@/components/scroll-reveal"

const display = Wix_Madefor_Display({
  variable: "--font-wix-display",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
})

const text = Wix_Madefor_Text({
  variable: "--font-wix-text",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
})

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
})

export const metadata: Metadata = {
  title: "Sentry",
  description:
    "A guard outside your AI buyer that holds supplier bank-change scams before payment.",
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${text.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        {children}
        <ScrollReveal />
      </body>
    </html>
  )
}
