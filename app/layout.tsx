import type { Metadata } from "next";
import "./globals.css";
import "./kawaii.css";

export const metadata: Metadata = {
  title: "Nosso Dinheiro 💛 | Finanças a dois",
  description: "O cantinho financeiro de vocês dois."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
