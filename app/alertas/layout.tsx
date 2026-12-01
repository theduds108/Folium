import type { Metadata } from "next";
import { metadadosPagina } from "@/lib/site";

export const metadata: Metadata = metadadosPagina({ titulo: "Alertas por e-mail", caminho: "/alertas/", indexar: false });

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
