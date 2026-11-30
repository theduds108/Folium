"use client";

import { useEffect, useRef, useState } from "react";
import { FormFeedback } from "./FormFeedback";
import { FormPesquisa } from "./FormPesquisa";

type Aba = "mensagem" | "pesquisa";

/**
 * Página /feedback com duas abas: mensagem livre (sugestão, problema, elogio) e a pesquisa de satisfação.
 * /feedback/?aba=pesquisa abre direto na pesquisa (link do convite no painel e no editor do portfólio).
 */
export function CentralFeedback() {
  const [aba, setAba] = useState<Aba>("mensagem");
  const topo = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("aba") === "pesquisa") setAba("pesquisa");
  }, []);

  const trocar = (nova: Aba) => {
    setAba(nova);
    // Guarda a aba no endereço (sem recarregar) para o voltar/atualizar manter a mesma aba.
    const url = new URL(window.location.href);
    if (nova === "pesquisa") url.searchParams.set("aba", "pesquisa");
    else url.searchParams.delete("aba");
    window.history.replaceState(null, "", url);
    topo.current?.scrollIntoView({ block: "nearest" });
  };

  const ABAS: { id: Aba; rotulo: string; dica: string }[] = [
    { id: "mensagem", rotulo: "Mensagem", dica: "Sugestão, problema ou elogio" },
    { id: "pesquisa", rotulo: "Pesquisa rápida", dica: "6 perguntas, 1 minuto" },
  ];

  return (
    <div ref={topo}>
      <div className="feedback-abas" role="tablist" aria-label="Como falar com a equipe">
        {ABAS.map((a) => (
          <button
            key={a.id}
            id={`aba-${a.id}`}
            type="button"
            role="tab"
            aria-selected={aba === a.id}
            aria-controls={`painel-${a.id}`}
            className={aba === a.id ? "feedback-aba ativa" : "feedback-aba"}
            onClick={() => trocar(a.id)}
          >
            <strong>{a.rotulo}</strong>
            <span>{a.dica}</span>
          </button>
        ))}
      </div>
      <div id={`painel-${aba}`} role="tabpanel" aria-labelledby={`aba-${aba}`}>
        {aba === "mensagem" ? <FormFeedback irParaPesquisa={() => trocar("pesquisa")} /> : <FormPesquisa irParaMensagem={() => trocar("mensagem")} />}
      </div>
    </div>
  );
}
