import "./globals.css";
export const metadata = { title: "Get your Yesper pass", description: "Turn your ZeroBots Human Pass into a private yes or no on Terminal 3.", icons: { icon: "/logo.svg" } };
export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };
export default function RootLayout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}
