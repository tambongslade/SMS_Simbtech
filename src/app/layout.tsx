import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import './globals.css';
import { SWRProvider } from '@/components/providers/SWRProvider';
import { AuthProvider } from '@/components/context/AuthContext';
import { LanguageProvider } from '@/components/context/LanguageContext';
import { Toaster } from 'react-hot-toast';
import { Inter } from 'next/font/google';
import type { Metadata, Viewport } from 'next';
import React from 'react';
import ServiceWorkerRegister from '@/components/pwa/ServiceWorkerRegister';
import ChunkErrorReload from '@/components/pwa/ChunkErrorReload';
import MaintenanceNotice from '@/components/pwa/MaintenanceNotice';
import CapacitorBackButton from '@/components/CapacitorBackButton';
import OneSignalInit from '@/components/OneSignalInit';
import PushPrompt from '@/components/PushPrompt';
import OfflineProvider from '@/components/offline/OfflineProvider';
import OfflineBanner from '@/components/offline/OfflineBanner';
import { MobileDateWheels } from '@/components/ui/MobileDateWheels';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  applicationName: 'SMS SSIC',
  title: {
    default: 'SMS SSIC - School Management System',
    template: '%s | SMS SSIC',
  },
  description: 'Manage students, teachers, fees, marks and academic activities.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'SMS SSIC',
  },
  icons: {
    icon: [
      { url: '/favicon.ico' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180' }],
  },
};

export const viewport: Viewport = {
  themeColor: '#1d4ed8',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  // Required for env(safe-area-inset-*) to report real values — without it the
  // fixed top nav renders under the status/notification bar on edge-to-edge
  // Android and notched iOS devices, swallowing the hamburger button.
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en-GB">
      <body className={inter.className} suppressHydrationWarning>
        <ServiceWorkerRegister />
        <ChunkErrorReload />
        <CapacitorBackButton />
        <OneSignalInit />
        {/* iPhone-style wheels for every date field on phones */}
        <MobileDateWheels />
        <SWRProvider>
          <AuthProvider>
            <LanguageProvider>
              {/* Updates and restarts: a maintenance screen instead of errors or sign-outs. */}
              <MaintenanceNotice />
              <OfflineProvider>
                <OfflineBanner />
                <PushPrompt />
                {children}
              </OfflineProvider>
            </LanguageProvider>
            <Toaster
              position="top-right"
              containerStyle={{ top: 'calc(var(--safe-top) + 1rem)' }}
              toastOptions={{
                duration: 4000,
                style: {
                  background: '#363636',
                  color: '#fff',
                },
                success: {
                  style: {
                    background: '#10b981',
                  },
                },
                error: {
                  style: {
                    background: '#ef4444',
                  },
                },
              }}
            />
          </AuthProvider>
        </SWRProvider>
      </body>
    </html>
  );
}
