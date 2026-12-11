import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import ReduxProvider from "../providers/ReduxProvider";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css"; // Toastify CSS
import { SocketProvider } from "../providers/SocketProvider";
import GlobalWidgets from "@/components/common/GlobalWidgets";
import IvrCallPopup from "@/features/ivr-calls/components/IvrCallPopup";
import BreakAlertPopup from "@/features/ivr-calls/components/BreakAlertPopup";
import BreakNoticePopup from "@/features/ivr-calls/components/BreakNoticePopup";
import LiveCallsPanel from "@/features/ivr-calls/components/LiveCallsPanel";
import MissedReminderPopup from "@/features/ivr-calls/components/MissedReminderPopup";


const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "PINNAK",
  description: "Black dashboard experience for Urbanatour",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        suppressHydrationWarning
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <ReduxProvider>
          <SocketProvider>
            <GlobalWidgets />
            {children}
            <IvrCallPopup />
            <LiveCallsPanel />
            <BreakAlertPopup />
            <BreakNoticePopup />
            <MissedReminderPopup />
            </SocketProvider>

          <ToastContainer
            position="top-right"
            autoClose={3000}
            hideProgressBar={false}
            newestOnTop={false}
            closeOnClick
            rtl={false}
            pauseOnFocusLoss
            draggable
            pauseOnHover
            theme="colored"
          />
        </ReduxProvider>
      </body>
    </html>
  );
}
