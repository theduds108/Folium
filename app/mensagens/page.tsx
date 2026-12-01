import type { Metadata } from "next";
import { Suspense } from "react";
import { metadadosPagina } from "@/lib/site";
import { SoComConta } from "@/components/SoComConta";
import { CabecalhoArquivo } from "@/components/CabecalhoArquivo";
import { CaixaMensagens } from "./CaixaMensagens";

export const metadata: Metadata = metadadosPagina({ titulo: "Mensagens", caminho: "/mensagens/", indexar: false });

export default function Mensagens() {
  return (
    <SoComConta titulo="Entre para ver suas mensagens" texto="As conversas ficam guardadas na sua conta. A conta é grátis.">
      <div className="container pagina">
        <CabecalhoArquivo
          rotulo="Conversa dentro do Fólium"
          titulo="Mensagens"
          descricao="Converse sem trocar telefone nem e-mail. Só vocês dois leem. Se algo não estiver certo, denuncie ou bloqueie."
        />
        <Suspense fallback={<p className="suave">Carregando…</p>}>
          <CaixaMensagens />
        </Suspense>
      </div>
    </SoComConta>
  );
}
