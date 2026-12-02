import type { Metadata } from "next";

import { pageTitle, site } from "@/lib/site";

import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: pageTitle(),
    template: `%s · ${site.name}`,
  },
  description: site.description,
  metadataBase: new URL(site.url),
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="tr">
      <body>{children}</body>
    </html>
  );
}
