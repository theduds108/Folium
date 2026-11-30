"use client";

import { useEffect, useState } from "react";
import type { Aluno } from "@/lib/data";
import { MarcaFolium } from "@/components/Marca";
import { QrCode } from "@/components/QrCode";
import { caminhoCurto } from "@/lib/link-curto";

/**
 * Peças que só aparecem no PDF do portfólio (Baixar em PDF / imprimir), nunca na tela.
 * O PDF leva o mesmo conteúdo que a pessoa vê na página e nenhum contato (WhatsApp, e-mail,
 * currículo): quem recebe o arquivo encontra o contato pelo link, dentro do Fólium.
 */

/** Faixa do topo: marca do Fólium e o selo de portfólio verificado. */
export function CabecalhoPdf() {
  return (
    <div className="pdf-cabecalho so-impressao" aria-hidden="true">
      <span className="logo marca-folium pdf-marca">
        <MarcaFolium />
      </span>
      <span className="pdf-cabecalho-selo">Portfólio de aluno verificado · UNISAGRADO</span>
    </div>
  );
}

/** Link curto e QR code do portfólio online, no lugar dos botões de contato. */
export function LinkNoPdf({ aluno }: { aluno: Pick<Aluno, "slug" | "real" | "nome"> }) {
  const [link, setLink] = useState("");
  // Só no navegador: o domínio vem de onde o site está aberto (produção, prévia ou local).
  useEffect(() => {
    const caminho = aluno.real ? caminhoCurto(aluno.slug) : `/aluno/${aluno.slug}`;
    setLink(`${window.location.origin}${caminho}`);
  }, [aluno.real, aluno.slug]);
  if (!link) return null;
  const primeiroNome = aluno.nome.split(" ")[0];
  return (
    <div className="pdf-link so-impressao">
      <QrCode texto={link} tamanho={84} className="pdf-qr" />
      <div>
        <span className="contato-rotulo">Portfólio online</span>
        <p className="pdf-link-url">{link.replace(/^https?:\/\//, "")}</p>
        <p className="pdf-link-ajuda">Aponte a câmera para ver os trabalhos em tamanho real e falar com {primeiroNome} pelo Fólium.</p>
      </div>
    </div>
  );
}
