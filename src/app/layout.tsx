import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";
import Image from "next/image";


const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "dbKite",
  description: "Intelligent Knowledge Navigator for Applications and Architecture",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#f9f9f7] text-[#0b0b0b] dark:bg-[#0d0d0d] dark:text-white">
        <header className="border-b border-black/10 dark:border-white/10">
          <nav className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
            <Link href="/" className="flex items-center gap-2 text-2xl font-bold text-blue-600 tracking-wide">
            <Image
              src="/logo.svg"
              alt="dbKite Logo"
              width={40}
              height={40}/>
              <span>dbKite</span>
            </Link>
            <div className="flex gap-6 text-sm text-[#52514e] dark:text-[#c3c2b7]">
              <Link href="/" className="hover:text-inherit">
                Ask
              </Link>
              <Link href="/dashboard" className="hover:text-inherit">
                Dashboard
              </Link>
            </div>
          </nav>
        </header>
        <div className="flex flex-1 flex-col">{children}</div>
      </body>
    </html>
  );
}
