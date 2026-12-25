import type { Metadata, Viewport } from 'next';
import React from 'react';
import ThemeRegistry from './ThemeRegistry';
import { CLUBHOUSE_GOOGLE_FONTS_URL } from './chess/appTheme';
import './globals.css';

export const metadata: Metadata = {
  title: 'Grandmaster Club — Live Chess, Bots & Stockfish Studio',
  description:
    'Play live multiplayer chess, challenge calibrated bots up to full-strength Stockfish NNUE, customize 24 boards and 22 SVG piece sets, and analyze deeply.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1.0,
  themeColor: '#101512',
};

export interface RootLayoutProps {
  children: React.ReactNode;
}

export default function RootLayout({ children }: RootLayoutProps): React.JSX.Element {
  return (
    <html lang="en" data-theme="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href={CLUBHOUSE_GOOGLE_FONTS_URL} />
      </head>
      <body>
        <ThemeRegistry>{children}</ThemeRegistry>
      </body>
    </html>
  );
}
