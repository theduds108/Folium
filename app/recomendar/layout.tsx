import type { Metadata } from "next";
import { metadadosPagina } from "@/lib/site";

// Link secreto que o aluno manda: fora do Google e sem repassar o endereço (com o código) a outros sites.
export const metadata: Metadata = { ...metadadosPagina({ titulo: "Escrever recomendação", caminho: "/recomendar/", indexar: false }), referrer: "no-referrer" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
