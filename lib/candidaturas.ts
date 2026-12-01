"use client";

// Candidatura com um clique e status. Tabela e regras em supabase/migrations/20261130210000_candidaturas.sql.
// A candidatura é a linha de public.interesses: o aluno cria (um toque no mural) ou retira;
// o status só muda pelas funções do banco, e só quem publicou a vaga muda.

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import { traduzirErro } from "./repositorio";
import { semMigracao } from "./negocios";
import { useConta } from "./conta";

export type StatusCandidatura = "enviada" | "vista" | "em_processo" | "encerrada";
export type ResultadoCandidatura = "selecionada" | "nao_selecionada" | "vaga_encerrada";

/** Etapas na ordem em que acontecem, com o nome que o aluno lê. */
export const ETAPAS: { status: StatusCandidatura; rotulo: string; explica: string }[] = [
  { status: "enviada", rotulo: "Enviada", explica: "A empresa recebeu seu portfólio." },
  { status: "vista", rotulo: "Vista", explica: "A empresa abriu a lista de candidatos." },
  { status: "em_processo", rotulo: "Em processo", explica: "Você está sendo considerado para a vaga." },
  { status: "encerrada", rotulo: "Encerrada", explica: "A empresa encerrou a sua candidatura." },
];

export const NOME_STATUS: Record<StatusCandidatura, string> = {
  enviada: "Enviada",
  vista: "Vista pela empresa",
  em_processo: "Em processo",
  encerrada: "Encerrada",
};

/** Como o aluno lê o fim da candidatura. */
export const NOME_RESULTADO_ALUNO: Record<ResultadoCandidatura, string> = {
  selecionada: "Você foi escolhido para a vaga. A empresa deve falar com você.",
  nao_selecionada: "Dessa vez a empresa seguiu com outro perfil. Continue se candidatando!",
  vaga_encerrada: "A vaga foi encerrada pela empresa antes de escolher alguém.",
};

/** Como o contratante escolhe o fim da candidatura (motivos prontos, sem texto livre). */
export const NOME_RESULTADO_EMPRESA: Record<ResultadoCandidatura, string> = {
  selecionada: "Encerrada: escolhido para a vaga",
  nao_selecionada: "Encerrada: seguimos com outro perfil",
  vaga_encerrada: "Encerrada: vaga cancelada",
};

export type MinhaCandidatura = {
  oportunidade_id: string;
  titulo: string;
  empresa: string;
  tipo: string;
  servico: string;
  cidade: string;
  contato: string;
  vaga_no_mural: boolean;
  status: StatusCandidatura;
  resultado: ResultadoCandidatura | null;
  criado_em: string;
  status_em: string;
  /** O status mudou desde a última vez que o aluno abriu "Minhas candidaturas". */
  novidade: boolean;
};

export type Candidato = {
  perfil_id: string;
  nome: string;
  slug: string;
  curso: string;
  semestre: number;
  status: StatusCandidatura;
  resultado: ResultadoCandidatura | null;
  criado_em: string;
  status_em: string;
};

/** Candidaturas do aluno logado, com o status de cada uma. */
export async function minhasCandidaturas(): Promise<MinhaCandidatura[]> {
  const sb = supabase();
  if (!sb) return [];
  const { data, error } = await sb.rpc("minhas_candidaturas");
  if (error) {
    if (semMigracao(error)) return [];
    throw traduzirErro(error);
  }
  return (data as MinhaCandidatura[]) ?? [];
}

/** O aluno abriu a lista: as mudanças já foram vistas e a bolinha some. */
export async function verMinhasCandidaturas() {
  const sb = supabase();
  if (!sb) return;
  await sb.rpc("ver_minhas_candidaturas").then(
    () => undefined,
    () => undefined,
  );
  window.dispatchEvent(new Event("folium-candidaturas-vistas"));
}

/** Candidatos de uma vaga do contratante. Abrir marca os novos como "vista". */
export async function abrirCandidatos(vagaId: string): Promise<Candidato[]> {
  const sb = supabase();
  if (!sb) return [];
  const { data, error } = await sb.rpc("abrir_candidatos", { p_vaga: vagaId });
  if (error) {
    if (semMigracao(error)) throw new Error("A lista de candidatos ainda não foi ativada pela equipe.");
    throw traduzirErro(error);
  }
  window.dispatchEvent(new Event("folium-candidatos-vistos"));
  return (data as Candidato[]) ?? [];
}

export async function mudarCandidatura(vagaId: string, perfilId: string, status: Exclude<StatusCandidatura, "enviada">, resultado: ResultadoCandidatura | null = null) {
  const sb = supabase();
  if (!sb) throw new Error("Banco não configurado");
  const { error } = await sb.rpc("mudar_candidatura", { p_vaga: vagaId, p_perfil: perfilId, p_status: status, p_resultado: resultado });
  if (error) throw traduzirErro(error);
}

/** Quantas candidaturas por vaga ainda não foram vistas pelo contratante (status "enviada"). */
export async function candidatosNovosPorVaga(): Promise<Record<string, number>> {
  const sb = supabase();
  if (!sb) return {};
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return {};
  // A regra do banco só devolve as candidaturas das vagas que a pessoa publicou.
  const { data, error } = await sb
    .from("interesses")
    .select("oportunidade_id, oportunidades!inner(autor_id)")
    .eq("status", "enviada")
    .eq("oportunidades.autor_id", u.user.id)
    .limit(500);
  if (error) return {};
  const conta: Record<string, number> = {};
  for (const l of (data as { oportunidade_id: string }[] | null) ?? []) conta[l.oportunidade_id] = (conta[l.oportunidade_id] ?? 0) + 1;
  return conta;
}

/**
 * Bolinha no cabeçalho.
 * Aluno: candidaturas cujo status mudou desde a última visita a "Minhas candidaturas".
 * Contratante: candidatos novos (ainda não vistos) nas próprias vagas.
 */
export function useAvisosCandidaturas() {
  const { conta } = useConta();
  const [n, setN] = useState(0);
  const contaId = conta?.id;
  const tipo = conta?.tipo;
  const pathname = usePathname() ?? "";
  const naPagina = tipo === "colaborador" ? pathname.startsWith("/candidaturas") : false;

  useEffect(() => {
    if (!contaId || !tipo || naPagina) {
      setN(0);
      return;
    }
    let ativo = true;
    const contar =
      tipo === "colaborador"
        ? minhasCandidaturas().then((l) => l.filter((c) => c.novidade).length)
        : candidatosNovosPorVaga().then((m) => Object.values(m).reduce((s, x) => s + x, 0));
    contar.then((x) => ativo && setN(x)).catch(() => ativo && setN(0));
    const zerar = () => setN(0);
    const recontar = () => candidatosNovosPorVaga().then((m) => ativo && setN(Object.values(m).reduce((s, x) => s + x, 0))).catch(() => undefined);
    window.addEventListener("folium-candidaturas-vistas", zerar);
    window.addEventListener("folium-candidatos-vistos", recontar);
    return () => {
      ativo = false;
      window.removeEventListener("folium-candidaturas-vistas", zerar);
      window.removeEventListener("folium-candidatos-vistos", recontar);
    };
  }, [contaId, tipo, pathname, naPagina]);

  return naPagina ? 0 : n;
}
