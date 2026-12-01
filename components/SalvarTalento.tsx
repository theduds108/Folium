"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import { TravaPremium } from "@/components/Area";
import { CartaoAluno } from "@/components/CartaoAluno";
import type { Aluno } from "@/lib/data";
import { useFavoritos } from "@/lib/favoritos";

function Estrela({ cheia }: { cheia: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
      <path
        d="M12 3.4l2.6 5.5 6 .8-4.4 4.1 1.1 5.9L12 16.8l-5.3 2.9 1.1-5.9-4.4-4.1 6-.8z"
        fill={cheia ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Botão de favoritar talento. Só aparece para contratantes.
 * Premium: põe ou tira dos favoritos (lista no painel). Grátis: abre, aqui mesmo, o convite
 * para a lista de espera do Premium (sem sair da página).
 *
 * `cartao` = versão pequena, só com a estrela, para os cartões da busca de talentos.
 */
export function SalvarTalento({ slug, nome, cartao = false }: { slug: string; nome?: string; cartao?: boolean }) {
  const fav = useFavoritos();
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const dialogo = useRef<HTMLDialogElement>(null);
  const id = useId();

  if (!fav.contratante) return null;

  const favorito = fav.tem(slug);
  const quem = nome ? ` ${nome}` : "";
  const classe = cartao
    ? `botao-favorito-cartao${favorito ? " favorito-ativo" : ""}`
    : `botao botao-contorno botao-salvar-talento${favorito ? " salvo-ativo" : ""}`;

  if (!fav.ativo)
    return (
      <>
        <button
          type="button"
          className={classe}
          aria-label={cartao ? `Favoritar${quem} (Premium)` : undefined}
          aria-haspopup="dialog"
          onClick={() => dialogo.current?.showModal()}
        >
          <Estrela cheia={false} />
          {!cartao && (
            <>
              Favoritar <span className="selo-plano selo-premium">Premium</span>
            </>
          )}
        </button>
        <dialog ref={dialogo} className="enquadrar janela-ajuda janela-favoritos" aria-labelledby={`${id}-t`}>
          <h2 id={`${id}-t`} className="sr-only">Favoritos de talentos</h2>
          <TravaPremium
            titulo="Favoritos de talentos"
            texto="Com o Premium, você marca a estrela em qualquer portfólio e monta sua lista de favoritos no painel, com uma anotação só sua em cada talento. Ninguém mais vê a sua lista."
          />
          <div className="janela-favoritos-rodape">
            <button type="button" className="botao botao-contorno" onClick={() => dialogo.current?.close()}>
              Fechar
            </button>
          </div>
        </dialog>
      </>
    );

  return (
    <>
      <button
        type="button"
        className={classe}
        aria-pressed={favorito}
        aria-label={cartao ? (favorito ? `Tirar${quem} dos favoritos` : `Favoritar${quem}`) : undefined}
        title={cartao ? (favorito ? "Nos seus favoritos" : "Favoritar") : undefined}
        disabled={ocupado || fav.lista === null}
        onClick={async () => {
          setOcupado(true);
          setErro("");
          try {
            await fav.alternar(slug, !favorito);
          } catch (e) {
            setErro((e as Error).message);
          } finally {
            setOcupado(false);
          }
        }}
      >
        <Estrela cheia={favorito} />
        {!cartao && (favorito ? "Nos seus favoritos" : "Favoritar")}
      </button>
      {!cartao && favorito && (
        <Link href="/painel#favoritos" className="link-mao link-favoritos">
          Ver meus favoritos
        </Link>
      )}
      {erro && (
        <p className={cartao ? "erro erro-favorito-cartao" : "erro"} role="alert" style={{ margin: 0 }}>
          {erro}
        </p>
      )}
    </>
  );
}

/**
 * Cartão do talento com a estrela de favoritar por cima da foto (só para contratantes).
 * A estrela fica fora do link do cartão, para não aninhar um botão dentro de um link.
 */
export function CartaoFavoritavel({ aluno }: { aluno: Aluno }) {
  const { contratante } = useFavoritos();
  if (!contratante) return <CartaoAluno aluno={aluno} />;
  return (
    <div className="polaroide-com-estrela">
      <CartaoAluno aluno={aluno} />
      <SalvarTalento slug={aluno.slug} nome={aluno.nome} cartao />
    </div>
  );
}
