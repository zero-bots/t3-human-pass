import "./globals.css";
import { ENDED } from "../lib/ended.js";
export const metadata = { title: ENDED ? "Yesper sign-up has ended" : "Get your Yesper pass", description: ENDED ? "Yesper’s test sign-up on Terminal 3 closed on 27 December 2026." : "Turn your ZeroBots Human Pass into a private yes or no on Terminal 3.", icons: { icon: "/logo.svg" } };
export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };
export default function RootLayout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}
