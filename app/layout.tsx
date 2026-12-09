import type { Metadata, Viewport } from 'next';
import { Fraunces, Plus_Jakarta_Sans, IBM_Plex_Mono, Noto_Sans_SC } from 'next/font/google';
import './globals.css';

const fraunces = Fraunces({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
  display: 'swap',
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const notoSC = Noto_Sans_SC({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-cjk',
  display: 'swap',
});

const plexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: '远路·声音列车 | 自然语流精听与语调跟读工作台',
  description: '基于 B站 Toy 平台与远路播客资源的自然语流精听实训与双轨语调跟读工作台——开启您的专属声音旅程。',
  openGraph: {
    title: '远路·声音列车 | 自然语流精听与语调跟读工作台',
    description: '把 12–24 秒真实英美播客原声转化为盲听检票、语流接驳、语音连轨透视与双轨跟读的五步声音旅程。',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: '远路·声音列车',
    description: '基于 B站 Toy 平台与远路播客资源的自然语流精听实训工作台。',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="zh-CN"
      className={`${fraunces.variable} ${jakarta.variable} ${notoSC.variable} ${plexMono.variable}`}
      suppressHydrationWarning
    >
      <body
        className="antialiased selection:bg-[#144A3E]/15 selection:text-[#144A3E] dark:selection:bg-[#E8A441]/25 dark:selection:text-[#F4E6C8]"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
