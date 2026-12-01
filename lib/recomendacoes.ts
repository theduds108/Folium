"use client";

// Recomendações de professores e colegas. Tabela e regras em supabase/migrations/20261201180000_recomendacoes.sql.
// Quem recomenda não precisa de conta: usa um link secreto (código longo) e o Fólium não guarda o e-mail dela.

import { supabase } from "./supabase";
import { traduzirErro } from "./repositorio";
import { semMigracao } from "./negocios";

export const RELACOES = [
  { valor: "professor", rotulo: "Professor(a)" },
  { valor: "orientador", rotulo: "Orientador(a)" },
  { valor: "supervisor", rotulo: "Supervisor(a) de estágio" },
  { valor: "colega", rotulo: "Colega de turma ou de trabalho" },
  { valor: "outro", rotulo: "Outra pessoa" },
] as const;
export type Relacao = (typeof RELACOES)[number]["valor"];
export const rotuloRelacao = (r: string) => RELACOES.find((x) => x.valor === r)?.rotulo ?? "Outra pessoa";

export type StatusRecomendacao = "convite" | "recebida" | "aprovada" | "recusada" | "retirada" | "removida";

/** Linha da lista do próprio aluno (só ele lê). */
export type MinhaRecomendacao = {
  id: string;
  codigo: string;
  destino: string;
  relacao: Relacao;
  autor_nome: string;
  autor_cargo: string;
  texto: string;
  status: StatusRecomendacao;
  criada_em: string;
  expira_em: string;
};

export const TEXTO_MIN = 40;
export const TEXTO_MAX = 800;

/** Endereço que o aluno manda para quem vai recomendar. */
export const linkDeRecomendacao = (codigo: string) => `${window.location.origin}/recomendar/?c=${encodeURIComponent(codigo)}`;

export async function minhasRecomendacoes(): Promise<MinhaRecomendacao[]> {
  const sb = supabase();
  if (!sb) return [];
  const { data, error } = await sb
    .from("recomendacoes")
    .select("id, codigo, destino, relacao, autor_nome, autor_cargo, texto, status, criada_em, expira_em")
    .order("criada_em", { ascending: false });
  if (error) {
    // SQL ainda não rodado: a seção aparece vazia em vez de quebrar o editor.
    if (semMigracao(error)) return [];
    throw traduzirErro(error);
  }
  return (data ?? []) as MinhaRecomendacao[];
}

export async function criarConviteRecomendacao(destino: string, relacao: Relacao): Promise<{ id: string; codigo: string }> {
  const sb = supabase();
  if (!sb) throw new Error("Banco não configurado");
  const { data, error } = await sb.rpc("criar_convite_recomendacao", { p_destino: destino.trim().slice(0, 60), p_relacao: relacao });
  if (error) throw traduzirErro(error);
  return data as { id: string; codigo: string };
}

export async function responderRecomendacao(id: string, acao: "aprovar" | "recusar" | "remover" | "apagar") {
  const sb = supabase();
  if (!sb) throw new Error("Banco não configurado");
  const { error } = await sb.rpc("responder_recomendacao", { p_id: id, p_acao: acao });
  if (error) throw traduzirErro(error);
}

/** O que a pessoa que recebeu o link enxerga: só o primeiro nome e o curso de quem pediu. */
export type ConviteVisto = {
  aluno: string;
  curso: string;
  relacao: Relacao;
  status: StatusRecomendacao;
  expirado: boolean;
  autor_nome: string;
  autor_cargo: string;
  texto: string;
};

export async function verConvite(codigo: string): Promise<ConviteVisto | null> {
  const sb = supabase();
  if (!sb) return null;
  const { data, error } = await sb.rpc("ver_convite_recomendacao", { p_codigo: codigo });
  if (error) throw traduzirErro(error);
  return (data as ConviteVisto | null) ?? null;
}

export async function enviarRecomendacao(codigo: string, nome: string, cargo: string, texto: string) {
  const sb = supabase();
  if (!sb) throw new Error("Banco não configurado");
  const { error } = await sb.rpc("enviar_recomendacao", { p_codigo: codigo, p_nome: nome, p_cargo: cargo, p_texto: texto });
  if (error) throw traduzirErro(error);
}

export async function retirarRecomendacao(codigo: string) {
  const sb = supabase();
  if (!sb) throw new Error("Banco não configurado");
  const { error } = await sb.rpc("retirar_recomendacao", { p_codigo: codigo });
  if (error) throw traduzirErro(error);
}

/** Equipe: texto de uma recomendação denunciada. */
export async function equipeVerRecomendacao(id: string): Promise<{ autor_nome: string; autor_cargo: string; texto: string; status: string; aluno_slug: string; aluno_nome: string } | null> {
  const sb = supabase();
  if (!sb) return null;
  const { data, error } = await sb.rpc("equipe_ver_recomendacao", { p_id: id });
  if (error) return null;
  return data as never;
}

export async function equipeRemoverRecomendacao(id: string) {
  const sb = supabase();
  if (!sb) throw new Error("Banco não configurado");
  const { error } = await sb.rpc("equipe_remover_recomendacao", { p_id: id });
  if (error) throw traduzirErro(error);
}
