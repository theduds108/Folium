import type { Metadata } from "next";
import { metadadosPagina } from "@/lib/site";

// Página de conta: fora do Google. A página é "use client", então os metadados ficam aqui.
export const metadata: Metadata = metadadosPagina({ titulo: "Minhas candidaturas", caminho: "/candidaturas/", indexar: false });

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
