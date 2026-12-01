import type { Metadata } from "next";
import { Suspense } from "react";
import { metadadosPagina } from "@/lib/site";
import { SoComConta } from "@/components/SoComConta";
import { MateriaPagina } from "./MateriaPagina";

export const metadata: Metadata = metadadosPagina({ titulo: "Matéria do Jornal", caminho: "/jornal/materia/", indexar: false });

/** Página de uma matéria do Jornal, aberta por /jornal/materia/?id=... (só para quem tem conta). */
export default function Materia() {
  return (
    <SoComConta titulo="Entre para ler a matéria" texto="O Jornal do Fólium é só para quem tem conta. A conta é grátis.">
      <Suspense fallback={null}>
        <MateriaPagina />
      </Suspense>
    </SoComConta>
  );
}
