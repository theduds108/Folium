import type { Metadata } from "next";
import { metadadosPagina } from "@/lib/site";

export const metadata: Metadata = metadadosPagina({ titulo: "Parar de receber alertas", caminho: "/alertas/sair/", indexar: false });

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
