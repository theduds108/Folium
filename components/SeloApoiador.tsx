"use client";

import { useEffect, useState } from "react";
import { FolhaMarca } from "@/components/Marca";
import { perfilApoiador } from "@/lib/negocios";

/**
 * Selo "Apoiador Premium" no portfólio de quem tem Premium em vigor, com uma moldura cobre na foto.
 * Só mostra sim ou não: nada da conta (vencimento, valor) chega à tela. Sem login ou sem o SQL, não aparece.
 */
export function SeloApoiador({ slug }: { slug: string }) {
  const [sim, setSim] = useState(false);
  useEffect(() => {
    let ativo = true;
    perfilApoiador(slug).then((v) => ativo && setSim(v)).catch(() => {});
    return () => {
      ativo = false;
    };
  }, [slug]);

  useEffect(() => {
    if (!sim) return;
    const moldura = document.querySelector(".perfil-apresenta .moldura");
    moldura?.classList.add("moldura-premium");
    return () => moldura?.classList.remove("moldura-premium");
  }, [sim]);

  if (!sim) return null;
  return (
    <span className="selo-apoiador" title="Esta pessoa apoia o Fólium com o plano Premium">
      <FolhaMarca className="selo-completo-folha" cor="#F6F0E4" nervura="#94532C" />
      Apoiador Premium
    </span>
  );
}
