import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import { Navbar } from '@/components/Navbar';
import { SolanaWalletProvider } from '@/components/SolanaWalletProvider';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
});

export const metadata: Metadata = {
  title: 'VouchCast — AI Fact-Check Audio Briefings Anchored on Solana',
  description:
    'Scrape primary sources, verify claims with Gemini 2.5 Flash, broadcast ElevenLabs audio briefings, and anchor immutable proofs on Solana Devnet.',
  icons: {
    icon: '/vouchcast-icon.png',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="bg-newsroom-grid font-sans antialiased selection:bg-emerald-500/30 selection:text-emerald-200">
        <SolanaWalletProvider>
          <Navbar />
          {children}
        </SolanaWalletProvider>
      </body>
    </html>
  );
}
