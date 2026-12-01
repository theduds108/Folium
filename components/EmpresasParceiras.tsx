"use client";

import { useEffect, useState } from "react";
import { ImgSegura } from "@/lib/arquivos";
import { parceirasPublicas, type ParceiraPublica } from "@/lib/parceiras";

/**
 * "Empresas parceiras": logos e depoimentos de empresas que autorizaram aparecer no site,
 * cadastradas pela equipe em /equipe. Sem nenhuma autorizada, a seção não aparece.
 * `variante` acompanha o layout da página: "inicio" (página inicial) ou "parcerias" (/parcerias).
 */
export function EmpresasParceiras({ variante = "inicio" }: { variante?: "inicio" | "parcerias" }) {
  const [lista, setLista] = useState<ParceiraPublica[]>([]);

  useEffect(() => {
    let ativo = true;
    parceirasPublicas().then((d) => { if (ativo) setLista(d); });
    return () => { ativo = false; };
  }, []);

  if (!lista.length) return null;

  const comDepoimento = lista.filter((p) => p.depoimento);
  const idTitulo = `t-parceiras-${variante}`;

  const conteudo = (
    <>
      <ul className="parceiras-logos" aria-label="Empresas parceiras">
        {lista.map((p) => (
          <li key={p.nome} className="parceira-logo">
            {p.logo_url ? (
              <ImgSegura src={p.logo_url} alt={p.nome} width={160} height={80} loading="lazy" />
            ) : (
              <span className="parceira-nome">{p.nome}</span>
            )}
          </li>
        ))}
      </ul>
      {comDepoimento.length > 0 && (
        <div className="grade-depoimentos parceiras-depoimentos">
          {comDepoimento.map((p) => (
            <figure key={p.nome} className="polaroide depoimento">
              <blockquote>“{p.depoimento}”</blockquote>
              <figcaption>
                {p.depoimento_autor ? `${p.depoimento_autor} · ` : ""}
                <strong>{p.nome}</strong>
              </figcaption>
            </figure>
          ))}
        </div>
      )}
      <p className="suave parceiras-nota">Empresas que autorizaram aparecer aqui, com depoimentos sem edição.</p>
    </>
  );

  if (variante === "parcerias")
    return (
      <section className="sb-bloco parceiras" aria-labelledby={idTitulo}>
        <p className="sb-sobretitulo">Quem já está com a gente</p>
        <h2 className="sb-h2" id={idTitulo}>Empresas parceiras do Fólium.</h2>
        {conteudo}
      </section>
    );

  return (
    <section className="secao parceiras" aria-labelledby={idTitulo}>
      <div className="container">
        <h2 id={idTitulo}>Empresas parceiras</h2>
        {conteudo}
      </div>
    </section>
  );
}
