"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useConta } from "./conta";
import { alternarSalvo, listarFavoritos, salvarNotaFavorito, type Favorito } from "./repositorio";

/**
 * Lista de favoritos do contratante Premium, compartilhada por todos os botões da página
 * (cartões da busca, portfólio e painel). Carrega uma vez e avisa todo mundo quando muda.
 */

type Estado = { dono: string | null; lista: Favorito[] | null; falhou: boolean };

let estado: Estado = { dono: null, lista: null, falhou: false };
let carregando: Promise<void> | null = null;
const ouvintes = new Set<() => void>();

function mudar(novo: Partial<Estado>) {
  estado = { ...estado, ...novo };
  ouvintes.forEach((f) => f());
}

function carregar(dono: string, forcar = false) {
  if (!forcar && estado.dono === dono && (estado.lista || carregando)) return;
  if (estado.dono !== dono) mudar({ dono, lista: null, falhou: false });
  const esta = listarFavoritos().then((lista) => {
    if (estado.dono !== dono) return;
    mudar(lista ? { lista, falhou: false } : { falhou: true });
  });
  carregando = esta.finally(() => {
    if (carregando === esta) carregando = null;
  });
}

const VAZIO: Estado = { dono: null, lista: null, falhou: false };

/**
 * Favoritos da conta logada. `ativo` = contratante com Premium em vigor (só então a lista existe).
 * `lista` é null enquanto carrega.
 */
export function useFavoritos() {
  const { conta, premium } = useConta();
  const ativo = conta?.tipo === "contratante" && premium;
  const dono = ativo ? conta!.id : null;

  useEffect(() => {
    if (dono) carregar(dono);
  }, [dono]);

  const atual = useSyncExternalStore(
    (f) => {
      ouvintes.add(f);
      return () => ouvintes.delete(f);
    },
    () => estado,
    () => VAZIO,
  );
  const meu = dono && atual.dono === dono ? atual : VAZIO;

  return {
    /** Contratante (Premium ou não): vê o botão. */
    contratante: conta?.tipo === "contratante",
    ativo,
    lista: meu.lista,
    falhou: meu.falhou,
    tem: (slug: string) => !!meu.lista?.some((f) => f.slug === slug),
    recarregar: () => dono && carregar(dono, true),
    async alternar(slug: string, favoritar: boolean) {
      await alternarSalvo(slug, favoritar);
      if (estado.dono !== dono) return;
      const lista = estado.lista ?? [];
      mudar({
        lista: favoritar
          ? [{ slug, nota: "", criadoEm: new Date().toISOString() }, ...lista.filter((f) => f.slug !== slug)]
          : lista.filter((f) => f.slug !== slug),
      });
    },
    async anotar(slug: string, nota: string) {
      await salvarNotaFavorito(slug, nota);
      if (estado.dono !== dono || !estado.lista) return;
      mudar({ lista: estado.lista.map((f) => (f.slug === slug ? { ...f, nota: nota.trim() } : f)) });
    },
  };
}
