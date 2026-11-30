"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useConta } from "@/lib/conta";
import { minhaPesquisa } from "@/lib/pesquisa";

const CHAVE = "folium-pesquisa-adiada";
/** "Agora não" esconde o convite por 14 dias neste aparelho. */
const DIAS_ADIADA = 14;
/** Quem já respondeu volta a ser convidado depois de 90 dias. */
const DIAS_PARA_CONVIDAR_DE_NOVO = 90;

/**
 * Cartão discreto que convida para a pesquisa de satisfação (no painel do contratante e no editor do portfólio).
 * Só aparece depois do tour, para quem não respondeu nos últimos 90 dias e não clicou em "Agora não" há pouco.
 */
export function ConvitePesquisa() {
  const { conta } = useConta();
  const [mostrar, setMostrar] = useState(false);
  const id = conta?.id;
  const pronto = !!conta && conta.tourVisto && (conta.tipo === "colaborador" || conta.tipo === "contratante");

  useEffect(() => {
    if (!id || !pronto) return;
    try {
      const adiada = Number(localStorage.getItem(`${CHAVE}-${id}`) || 0);
      if (Date.now() - adiada < DIAS_ADIADA * 86_400_000) return;
    } catch {
      /* sem localStorage: mostra mesmo assim */
    }
    let ativo = true;
    minhaPesquisa()
      .then((p) => {
        if (!ativo) return;
        const antiga = !p || Date.now() - new Date(p.criado_em).getTime() > DIAS_PARA_CONVIDAR_DE_NOVO * 86_400_000;
        setMostrar(antiga);
      })
      .catch(() => undefined);
    return () => { ativo = false; };
  }, [id, pronto]);

  if (!mostrar) return null;

  return (
    <aside className="cartao convite-pesquisa" aria-label="Pesquisa de satisfação">
      <span className="convite-pesquisa-rotulo">1 minuto</span>
      <p className="convite-pesquisa-titulo">Como está sendo o Fólium para você?</p>
      <p className="suave">Responda a pesquisa rápida e ajude a equipe a melhorar. Se quiser, seu comentário pode virar depoimento.</p>
      <div className="convite-pesquisa-acoes">
        <Link href="/feedback/?aba=pesquisa" className="botao botao-verde botao-pequeno">Responder</Link>
        <button
          type="button"
          className="botao botao-contorno botao-pequeno"
          onClick={() => {
            try { localStorage.setItem(`${CHAVE}-${id}`, String(Date.now())); } catch { /* ignora */ }
            setMostrar(false);
          }}
        >
          Agora não
        </button>
      </div>
    </aside>
  );
}
