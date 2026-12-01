import type { Metadata } from "next";
import { metadadosPagina } from "@/lib/site";
import { SoComConta } from "@/components/SoComConta";
import { CabecalhoArquivo } from "@/components/CabecalhoArquivo";
import { ListaEstagios } from "./ListaEstagios";

export const metadata: Metadata = metadadosPagina({ titulo: "Estágios", caminho: "/estagios/", indexar: false });

export default function Estagios() {
  return (
    <SoComConta titulo="Entre para ver seus estágios" texto="Os estágios ficam guardados na sua conta. A conta é grátis.">
      <div className="container pagina">
        <CabecalhoArquivo
          rotulo="Tudo organizado"
          titulo="Estágios"
          descricao="Registro do estágio, modelo de termo para imprimir, quem já assinou e as horas de cada semana. O documento oficial é sempre o da sua faculdade."
        />
        <ListaEstagios />
      </div>
    </SoComConta>
  );
}
