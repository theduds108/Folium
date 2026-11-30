"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useConta } from "@/lib/conta";
import { NOVIDADES, novidadesPara, type Novidade } from "@/lib/novidades";

/**
 * Controle das novidades já vistas. Fica guardado no navegador (localStorage), separado por conta,
 * então cada pessoa vê o selo "Novo" até abrir a página de novidades. Sem dados pessoais e sem banco.
 */

const CHAVE = "folium-novidades-vistas-";
const EVENTO = "folium-novidades-vistas";

function ler(dono: string): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE + dono) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function useNovidades() {
  const { conta } = useConta();
  const dono = conta?.id ?? "visitante";
  const lista: Novidade[] = useMemo(() => novidadesPara(conta?.tipo), [conta?.tipo]);
  const [vistas, setVistas] = useState<string[] | null>(null);

  useEffect(() => {
    const atualizar = () => setVistas(ler(dono));
    atualizar();
    window.addEventListener(EVENTO, atualizar);
    return () => window.removeEventListener(EVENTO, atualizar);
  }, [dono]);

  const marcarTodasVistas = useCallback(() => {
    try {
      localStorage.setItem(CHAVE + dono, JSON.stringify(NOVIDADES.map((n) => n.id)));
    } catch {
      /* navegador sem armazenamento: o selo volta na próxima visita */
    }
    window.dispatchEvent(new Event(EVENTO));
  }, [dono]);

  const idsNovos = vistas ? lista.filter((n) => !vistas.includes(n.id)).map((n) => n.id) : [];
  return { lista, idsNovos, quantidade: idsNovos.length, carregado: vistas !== null, marcarTodasVistas };
}
