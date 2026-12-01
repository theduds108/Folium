"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useState } from "react";
import { TravaPremium } from "@/components/Area";
import { CartaoFavoritavel } from "@/components/SalvarTalento";
import { ALUNOS_VITRINE, type Aluno } from "@/lib/data";
import { useFavoritos } from "@/lib/favoritos";
import { listarAlunosReais, NOTA_FAVORITO_MAX, type Favorito } from "@/lib/repositorio";

/** Seção "Favoritos" do painel do contratante. Premium: a lista; grátis: convite para a lista de espera. */
export function FavoritosPainel({ premium }: { premium: boolean }) {
  const fav = useFavoritos();
  const [alunos, setAlunos] = useState<Aluno[] | null>(null);
  const [busca, setBusca] = useState("");
  const idBusca = useId();

  useEffect(() => {
    if (!premium) return;
    listarAlunosReais().then((reais) => setAlunos([...reais, ...ALUNOS_VITRINE]));
  }, [premium]);

  const itens = useMemo(() => {
    if (!fav.lista || !alunos) return null;
    return fav.lista
      .map((f) => ({ f, aluno: alunos.find((a) => a.slug === f.slug) }))
      .filter((x): x is { f: Favorito; aluno: Aluno } => !!x.aluno);
  }, [fav.lista, alunos]);

  const termo = busca.trim().toLowerCase();
  const visiveis = (itens ?? []).filter(
    ({ f, aluno }) =>
      !termo ||
      [aluno.nome, aluno.curso, aluno.titulo, f.nota, ...aluno.servicos].some((t) => (t ?? "").toLowerCase().includes(termo)),
  );

  return (
    <section className="secao" aria-labelledby="titulo-favoritos" id="favoritos">
      <div className="secao-titulo">
        <h2 id="titulo-favoritos">Favoritos</h2>
        {premium && itens && itens.length > 0 && (
          <span className="ajuda">{itens.length === 1 ? "1 talento" : `${itens.length} talentos`} · só você vê esta lista</span>
        )}
      </div>
      {!premium ? (
        <TravaPremium
          titulo="Guarde quem chamou sua atenção"
          texto="Com o Premium, a estrela de favoritar aparece em cada portfólio e na busca de talentos. A sua lista fica aqui, com uma anotação só sua em cada talento, pronta para quando surgir o próximo trabalho."
        />
      ) : fav.falhou ? (
        <div className="cartao vazio" role="alert">
          <p className="suave">Não deu para carregar seus favoritos. Deve ter sido a internet.</p>
          <button type="button" className="botao botao-contorno" onClick={() => fav.recarregar()}>Tentar de novo</button>
        </div>
      ) : itens === null ? (
        <p className="suave">Carregando…</p>
      ) : itens.length === 0 ? (
        <div className="cartao bloco painel-vazio">
          <p className="suave">
            Toque na estrela de um portfólio, ou de um cartão em Encontrar talentos, para ele aparecer aqui.
          </p>
          <Link href="/talentos" className="botao botao-contorno">Ver talentos</Link>
        </div>
      ) : (
        <>
          {itens.length > 3 && (
            <div className="favoritos-topo">
              <label htmlFor={idBusca} className="sr-only">Buscar nos favoritos</label>
              <input
                id={idBusca}
                type="search"
                className="campo-busca-favoritos"
                placeholder="Buscar por nome, curso, serviço ou anotação"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
            </div>
          )}
          {visiveis.length === 0 ? (
            <p className="suave" role="status">Nenhum favorito com “{busca}”.</p>
          ) : (
            <ul className="grade-alunos lista-favoritos" aria-label="Seus favoritos">
              {visiveis.map(({ f, aluno }) => (
                <li key={f.slug} className="favorito-item">
                  <CartaoFavoritavel aluno={aluno} />
                  <NotaFavorito favorito={f} nome={aluno.nome} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

function NotaFavorito({ favorito, nome }: { favorito: Favorito; nome: string }) {
  const fav = useFavoritos();
  const [texto, setTexto] = useState(favorito.nota);
  const [estado, setEstado] = useState<"" | "salvando" | "salvo" | "erro">("");
  const [erro, setErro] = useState("");
  const id = useId();
  const mudou = texto.trim() !== favorito.nota;

  return (
    <form
      className="favorito-nota"
      onSubmit={async (e) => {
        e.preventDefault();
        setEstado("salvando");
        setErro("");
        try {
          await fav.anotar(favorito.slug, texto);
          setEstado("salvo");
        } catch (err) {
          setErro((err as Error).message);
          setEstado("erro");
        }
      }}
    >
      <label htmlFor={id}>Sua anotação sobre {nome}</label>
      <textarea
        id={id}
        maxLength={NOTA_FAVORITO_MAX}
        value={texto}
        placeholder="Ex.: chamar para a campanha de março"
        onChange={(e) => {
          setTexto(e.target.value);
          setEstado("");
        }}
      />
      <div className="favorito-nota-acoes">
        <span className="ajuda">{texto.length}/{NOTA_FAVORITO_MAX} · só você vê</span>
        {estado === "salvo" && !mudou ? (
          <span className="salvo" role="status">Anotação salva</span>
        ) : (
          <button type="submit" className="botao botao-contorno" disabled={!mudou || estado === "salvando"}>
            {estado === "salvando" ? "Salvando…" : "Salvar anotação"}
          </button>
        )}
      </div>
      {erro && <p className="erro" role="alert" style={{ margin: 0 }}>{erro}</p>}
    </form>
  );
}
