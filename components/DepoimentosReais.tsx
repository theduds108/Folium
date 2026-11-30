"use client";

import { useEffect, useState } from "react";
import { depoimentosPublicos, type Depoimento } from "@/lib/pesquisa";

/**
 * "Quem já usou" na página inicial, só com depoimentos de verdade: escritos na pesquisa de satisfação,
 * autorizados por quem escreveu e publicados pela equipe. Sem nenhum publicado, a seção não aparece.
 */
export function DepoimentosReais() {
  const [lista, setLista] = useState<Depoimento[]>([]);

  useEffect(() => {
    let ativo = true;
    depoimentosPublicos().then((d) => { if (ativo) setLista(d); });
    return () => { ativo = false; };
  }, []);

  if (!lista.length) return null;

  return (
    <section className="secao" aria-labelledby="t-depoimentos">
      <div className="container">
        <h2 id="t-depoimentos">Quem já usou</h2>
        <div className="grade-depoimentos">
          {lista.map((d, i) => (
            <figure key={i} className="polaroide depoimento">
              <blockquote>“{d.texto}”</blockquote>
              <figcaption>{d.autor}</figcaption>
            </figure>
          ))}
        </div>
        <p className="suave" style={{ fontSize: "var(--t-pequeno)", marginTop: 12 }}>
          Depoimentos reais, publicados com a autorização de quem escreveu, sem edição.
        </p>
      </div>
    </section>
  );
}
