"use client";

// Pesquisa de satisfação (30/11/2026): alunos e contratantes respondem em 1 minuto na página /feedback.
// Tabela, regras de acesso e funções em supabase/migrations/20261130180000_pesquisa_satisfacao.sql.

import { semMigracao } from "./negocios";
import { traduzirErro } from "./repositorio";
import { supabase } from "./supabase";

/** Respostas da mesma conta: no máximo 1 a cada 30 dias (o banco também trava). */
export const DIAS_ENTRE_RESPOSTAS = 30;

export const MAIS_AJUDOU: Record<"colaborador" | "contratante", string[]> = {
  colaborador: ["Montar o portfólio", "Ser encontrado por contratantes", "Mural de vagas", "Guia de preços", "PDF e link do portfólio", "Combinados e avaliações"],
  contratante: ["Encontrar talentos", "Ver o trabalho antes de conversar", "Publicar vagas", "Guia de preços", "Combinados e avaliações", "Segurança e aprovação das contas"],
};

export type Assinatura = "nome" | "anonimo";

export type RespostaPesquisa = {
  nota: number;
  recomenda: number;
  facilidade: number | null;
  mais_ajudou: string;
  melhorar: string;
  comentario: string;
  autoriza_depoimento: boolean;
  assinatura: Assinatura;
};

export type MinhaPesquisa = RespostaPesquisa & { id: string; criado_em: string; publicado_em: string | null };

export type PesquisaEquipe = MinhaPesquisa & { tipo_conta: "colaborador" | "contratante" };

const avisoSemSql = "A pesquisa ainda não foi ligada no banco. Avise a equipe do Fólium.";

/** Última resposta de quem está logado. null = nunca respondeu (ou sem banco / SQL ainda não rodado). */
export async function minhaPesquisa(): Promise<MinhaPesquisa | null> {
  const sb = supabase();
  if (!sb) return null;
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return null;
  const { data, error } = await sb
    .from("pesquisas_satisfacao")
    .select("id, nota, recomenda, facilidade, mais_ajudou, melhorar, comentario, autoriza_depoimento, assinatura, publicado_em, criado_em")
    .eq("autor_id", u.user.id)
    .order("criado_em", { ascending: false })
    .limit(1);
  if (error) {
    if (semMigracao(error)) return null;
    throw traduzirErro(error);
  }
  return ((data as MinhaPesquisa[] | null) ?? [])[0] ?? null;
}

/** Já respondeu nos últimos 30 dias? */
export function respondeuRecente(p: MinhaPesquisa | null) {
  return !!p && Date.now() - new Date(p.criado_em).getTime() < DIAS_ENTRE_RESPOSTAS * 86_400_000;
}

export async function enviarPesquisa(r: RespostaPesquisa) {
  const sb = supabase();
  if (!sb) return; // modo demonstração: não guarda nada
  const { data: u } = await sb.auth.getUser();
  if (!u.user) throw new Error("Entre na sua conta para responder a pesquisa.");
  const comentario = r.comentario.trim().slice(0, 600);
  const { error } = await sb.from("pesquisas_satisfacao").insert({
    autor_id: u.user.id,
    nota: r.nota,
    recomenda: r.recomenda,
    facilidade: r.facilidade,
    mais_ajudou: r.mais_ajudou.slice(0, 80),
    melhorar: r.melhorar.trim().slice(0, 600),
    comentario,
    autoriza_depoimento: !!comentario && r.autoriza_depoimento,
    assinatura: r.assinatura,
  });
  if (error) {
    if (/ja respondida/i.test(error.message)) throw new Error("Você já respondeu a pesquisa neste mês. Obrigado! Dá para responder de novo depois de 30 dias.");
    if (/só para alunos e contratantes/i.test(error.message)) throw new Error("A pesquisa é para contas de aluno e de contratante.");
    if (semMigracao(error)) throw new Error(avisoSemSql);
    throw traduzirErro(error);
  }
}

/** Retira a autorização de usar o comentário como depoimento (sai do site na hora, se estiver publicado). */
export async function retirarDepoimento(id: string) {
  const sb = supabase();
  if (!sb) return;
  const { error } = await sb.rpc("retirar_depoimento", { p_id: id });
  if (error) throw semMigracao(error) ? new Error(avisoSemSql) : traduzirErro(error);
}

export type Depoimento = { texto: string; autor: string };

/** Depoimentos autorizados por quem escreveu e publicados pela equipe. Vazio se nada publicado ou sem SQL. */
export async function depoimentosPublicos(): Promise<Depoimento[]> {
  const sb = supabase();
  if (!sb) return [];
  const { data, error } = await sb.rpc("depoimentos_publicos");
  if (error) return [];
  return ((data as Depoimento[] | null) ?? []).filter((d) => d && d.texto);
}

// ---- Equipe -------------------------------------------------------------------------------

/** Todas as respostas (o banco só entrega para quem está na equipe). null = SQL ainda não rodado. */
export async function equipePesquisas(): Promise<PesquisaEquipe[] | null> {
  const sb = supabase();
  if (!sb) throw new Error("Banco não configurado");
  const { data, error } = await sb
    .from("pesquisas_satisfacao")
    .select("id, tipo_conta, nota, recomenda, facilidade, mais_ajudou, melhorar, comentario, autoriza_depoimento, assinatura, publicado_em, criado_em")
    .order("criado_em", { ascending: false })
    .limit(500);
  if (error) {
    if (semMigracao(error)) return null;
    throw traduzirErro(error);
  }
  return (data as PesquisaEquipe[]) ?? [];
}

export async function equipePublicarDepoimento(id: string, publicar: boolean) {
  const sb = supabase();
  if (!sb) throw new Error("Banco não configurado");
  const { error } = await sb.rpc("equipe_publicar_depoimento", { p_id: id, p_publicar: publicar });
  if (error) throw /não foi autorizado/.test(error.message) ? new Error(error.message) : traduzirErro(error);
}

export async function equipeExcluirPesquisa(id: string) {
  const sb = supabase();
  if (!sb) throw new Error("Banco não configurado");
  const { data, error } = await sb.from("pesquisas_satisfacao").delete().eq("id", id).select("id");
  if (error) throw traduzirErro(error);
  if (!data?.length) throw new Error("Não deu para excluir. Confira se o SQL 20261130180000_pesquisa_satisfacao.sql foi rodado.");
}

/** Resumo para a equipe: médias, NPS (% que recomendaria com 9–10 menos % com 0–6) e o que mais ajudou. */
export function resumirPesquisas(lista: PesquisaEquipe[]) {
  const n = lista.length;
  const media = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const promotores = lista.filter((p) => p.recomenda >= 9).length;
  const detratores = lista.filter((p) => p.recomenda <= 6).length;
  const contagem = new Map<string, number>();
  for (const p of lista) if (p.mais_ajudou) contagem.set(p.mais_ajudou, (contagem.get(p.mais_ajudou) ?? 0) + 1);
  return {
    n,
    alunos: lista.filter((p) => p.tipo_conta === "colaborador").length,
    contratantes: lista.filter((p) => p.tipo_conta === "contratante").length,
    nota: media(lista.map((p) => p.nota)),
    facilidade: media(lista.filter((p) => p.facilidade).map((p) => p.facilidade as number)),
    nps: n ? Math.round(((promotores - detratores) / n) * 100) : null,
    promotores,
    neutros: n - promotores - detratores,
    detratores,
    autorizados: lista.filter((p) => p.autoriza_depoimento).length,
    publicados: lista.filter((p) => p.publicado_em).length,
    maisAjudou: [...contagem.entries()].sort((a, b) => b[1] - a[1]),
  };
}
