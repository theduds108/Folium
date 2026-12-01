"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useConta } from "@/lib/conta";
import { DIAS_NOVA, diasDesde, filtrarPara, juntarNovidades, novidadesDaEquipe, type Novidade } from "@/lib/novidades";

/**
 * Controle das novidades já vistas. Fica guardado no navegador (localStorage), separado por conta,
 * então cada pessoa vê o selo "Novo" só no que ainda não viu. Sem dados pessoais e sem banco.
 *
 * Conta como nova: novidade para o tipo da conta, que a pessoa ainda não viu e com até DIAS_NOVA dias.
 * Assim quem acabou de chegar não recebe um "12 novas" de coisas antigas.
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
  const { conta, carregando } = useConta();
  const dono = conta?.id ?? "visitante";
  const [daEquipe, setDaEquipe] = useState<Novidade[]>([]);
  const [equipePronta, setEquipePronta] = useState(false);
  const [lidas, setLidas] = useState<{ dono: string; ids: string[] } | null>(null);
  // Só vale a leitura da conta atual (evita usar por um instante as do visitante logo depois de entrar).
  const vistas = lidas && lidas.dono === dono ? lidas.ids : null;

  useEffect(() => {
    let ativo = true;
    novidadesDaEquipe().then((l) => { if (ativo) { setDaEquipe(l); setEquipePronta(true); } });
    return () => { ativo = false; };
  }, []);

  const lista: Novidade[] = useMemo(() => filtrarPara(juntarNovidades(daEquipe), conta?.tipo), [daEquipe, conta?.tipo]);

  useEffect(() => {
    const atualizar = () => setLidas({ dono, ids: ler(dono) });
    atualizar();
    window.addEventListener(EVENTO, atualizar);
    window.addEventListener("storage", atualizar);
    return () => {
      window.removeEventListener(EVENTO, atualizar);
      window.removeEventListener("storage", atualizar);
    };
  }, [dono]);

  /** Marca como vistas as que estão na lista agora (as que a equipe publicar depois continuam novas). */
  const marcarTodasVistas = useCallback(() => {
    try {
      const antes = ler(dono);
      const faltam = lista.map((n) => n.id).filter((id) => !antes.includes(id));
      if (!faltam.length) return; // nada novo: não grava nem avisa (evita repetir sem fim)
      localStorage.setItem(CHAVE + dono, JSON.stringify([...antes, ...faltam].slice(-300)));
    } catch {
      /* navegador sem armazenamento: o selo volta na próxima visita */
      return;
    }
    window.dispatchEvent(new Event(EVENTO));
  }, [dono, lista]);

  const idsNovos = useMemo(
    () => (vistas ? lista.filter((n) => !vistas.includes(n.id) && diasDesde(n.data) <= DIAS_NOVA).map((n) => n.id) : []),
    [lista, vistas],
  );
  return { lista, idsNovos, quantidade: idsNovos.length, carregado: vistas !== null && equipePronta && !carregando, tipo: conta?.tipo ?? null, marcarTodasVistas };
}
