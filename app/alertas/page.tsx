"use client";

import { CabecalhoArquivo } from "@/components/CabecalhoArquivo";
import { CartaoAlertas } from "@/components/CartaoAlertas";
import { SoComConta } from "@/components/SoComConta";

/** Escolher (ou desligar) os alertas por e-mail. Só para quem tem conta. */
export default function Alertas() {
  return (
    <SoComConta titulo="Entre para escolher seus alertas" texto="Os alertas por e-mail usam o seu portfólio ou as suas vagas, por isso são só para quem tem conta.">
      <div className="container pagina">
        <CabecalhoArquivo rotulo="Sua conta" titulo="Alertas por e-mail" descricao="Escolha se quer receber um aviso quando aparecer algo que combina com você, e com que frequência." />
        <div className="pagina-estreita" style={{ margin: "0 auto" }}>
          <CartaoAlertas />
        </div>
      </div>
    </SoComConta>
  );
}
