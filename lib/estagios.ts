// Gestão de estágio: registro, aceite, assinaturas marcadas e horas por semana.
// O Fólium NÃO é agente de integração e NÃO emite contrato com valor jurídico: o termo oficial é da faculdade.
// Tabelas e regras de acesso em supabase/migrations/20261130210000_estagios.sql.

import { supabase } from "./supabase";
import { traduzirErro } from "./repositorio";
import { semMigracao } from "./negocios";

export type StatusEstagio = "proposto" | "aceito" | "recusado" | "cancelado" | "encerrado";
export type Modalidade = "obrigatorio" | "nao_obrigatorio";

export type Estagio = {
  id: string;
  contratante_id: string;
  perfil_id: string;
  oportunidade_id: string | null;
  contratante_nome: string;
  modalidade: Modalidade;
  area: string;
  atividades: string;
  instituicao: string;
  curso: string;
  supervisor: string;
  horas_dia: number;
  horas_semana: number;
  inicio: string;
  fim: string;
  bolsa: string;
  auxilio_transporte: string;
  seguro: boolean;
  status: StatusEstagio;
  termo_aluno_em: string | null;
  termo_empresa_em: string | null;
  termo_instituicao_em: string | null;
  relatorio_em: string | null;
  criado_em: string;
  aceito_em: string | null;
  encerrado_em: string | null;
  perfil?: { nome: string; slug: string; curso: string } | null;
};

export type NovoEstagio = Pick<
  Estagio,
  "perfil_id" | "modalidade" | "area" | "atividades" | "instituicao" | "curso" | "supervisor" | "horas_dia" | "horas_semana" | "inicio" | "fim" | "bolsa" | "auxilio_transporte" | "seguro"
> & { oportunidade_id?: string | null };

export const NOME_STATUS_ESTAGIO: Record<StatusEstagio, string> = {
  proposto: "Esperando o aluno",
  aceito: "Estágio em andamento",
  recusado: "Recusado",
  cancelado: "Cancelado",
  encerrado: "Encerrado",
};

export const NOME_MODALIDADE: Record<Modalidade, string> = {
  obrigatorio: "Obrigatório (exigido pelo curso)",
  nao_obrigatorio: "Não obrigatório",
};

export type AcaoEstagio = "aceitar" | "recusar" | "cancelar" | "encerrar" | "relatorio" | "assinei" | "desfazer_assinatura" | "faculdade_assinou" | "desfazer_faculdade";

export async function meusEstagios(): Promise<Estagio[]> {
  const sb = supabase();
  if (!sb) return [];
  const { data, error } = await sb.from("estagios").select("*, perfil:perfis(nome, slug, curso)").order("criado_em", { ascending: false });
  if (error) {
    if (semMigracao(error)) return [];
    throw traduzirErro(error);
  }
  return (data as Estagio[]) ?? [];
}

/** Confere as regras da Lei do Estágio antes de mandar. Devolve a mensagem do problema, ou "". */
export function validarEstagio(e: Pick<NovoEstagio, "modalidade" | "horas_dia" | "horas_semana" | "inicio" | "fim" | "bolsa" | "auxilio_transporte" | "seguro">): string {
  if (e.horas_dia < 1 || e.horas_dia > 6) return "A jornada de estágio é de no máximo 6 horas por dia.";
  if (e.horas_semana < 1 || e.horas_semana > 30) return "A jornada de estágio é de no máximo 30 horas por semana.";
  if (e.horas_semana > e.horas_dia * 6) return "As horas da semana não cabem em 6 dias com essa jornada diária.";
  if (!e.inicio || !e.fim || e.fim <= e.inicio) return "A data de fim precisa ser depois do início.";
  const limite = new Date(e.inicio + "T00:00:00");
  limite.setFullYear(limite.getFullYear() + 2);
  if (new Date(e.fim + "T00:00:00") > limite) return "O estágio na mesma empresa dura no máximo 2 anos.";
  if (e.modalidade === "nao_obrigatorio" && (!e.bolsa.trim() || !e.auxilio_transporte.trim()))
    return "Estágio não obrigatório precisa de bolsa e auxílio-transporte combinados.";
  if (!e.seguro) return "O estágio precisa ter seguro contra acidentes pessoais, pago pela empresa ou pela faculdade.";
  return "";
}

export async function registrarEstagio(e: NovoEstagio) {
  const problema = validarEstagio(e);
  if (problema) throw new Error(problema);
  const sb = supabase();
  if (!sb) throw new Error("Banco não configurado");
  const { error } = await sb.from("estagios").insert({ ...e, oportunidade_id: e.oportunidade_id || null });
  if (!error) return;
  if (semMigracao(error)) throw new Error("A gestão de estágio ainda não foi ativada pela equipe.");
  if (/Muitos estágios/.test(error.message)) throw new Error("Você registrou muitos estágios hoje. Tente amanhã.");
  throw traduzirErro(error);
}

export async function mudarEstagio(id: string, acao: AcaoEstagio) {
  const sb = supabase();
  if (!sb) throw new Error("Banco não configurado");
  const { error } = await sb.rpc("mudar_estagio", { p_id: id, p_acao: acao });
  if (error) throw traduzirErro(error);
}

// Horas por semana ------------------------------------------------------------------------------

export type HorasSemana = { id: string; estagio_id: string; semana: string; horas: number; nota: string; criado_em: string; confirmado_em: string | null };

export async function horasDoEstagio(estagioId: string): Promise<HorasSemana[]> {
  const sb = supabase();
  if (!sb) return [];
  const { data, error } = await sb.from("estagio_horas").select("*").eq("estagio_id", estagioId).order("semana", { ascending: false });
  if (error) {
    if (semMigracao(error)) return [];
    throw traduzirErro(error);
  }
  return (data as HorasSemana[]) ?? [];
}

/** Segunda-feira da semana de uma data (AAAA-MM-DD). */
export function segundaDaSemana(d = new Date()): string {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
}

export async function anotarHoras(estagioId: string, semana: string, horas: number, nota: string) {
  const sb = supabase();
  if (!sb) throw new Error("Banco não configurado");
  const { error } = await sb.from("estagio_horas").insert({ estagio_id: estagioId, semana, horas, nota });
  if (!error) return;
  if (error.code === "23505") throw new Error("Essa semana já foi anotada. Apague a anotação para refazer.");
  throw traduzirErro(error);
}

export async function apagarHoras(id: string) {
  const sb = supabase();
  if (!sb) throw new Error("Banco não configurado");
  const { error } = await sb.from("estagio_horas").delete().eq("id", id);
  if (error) throw traduzirErro(error);
}

export async function confirmarHoras(id: string, confirmar: boolean) {
  const sb = supabase();
  if (!sb) throw new Error("Banco não configurado");
  const { error } = await sb.rpc("confirmar_horas", { p_id: id, p_confirmar: confirmar });
  if (error) throw traduzirErro(error);
}

// Lembretes de datas ----------------------------------------------------------------------------

function diasAte(data: string): number {
  const hoje = new Date();
  const alvo = new Date(data + "T00:00:00");
  return Math.round((alvo.getTime() - new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()).getTime()) / 86400000);
}

/** Avisos simples do estágio em andamento: fim chegando e relatório semestral. */
export function lembretes(e: Estagio): string[] {
  if (e.status !== "aceito") return [];
  const avisos: string[] = [];
  const falta = diasAte(e.fim);
  if (falta < 0) avisos.push("A data de fim já passou. Encerre o estágio aqui e confirme o encerramento com a faculdade.");
  else if (falta <= 30) avisos.push(`O estágio termina em ${falta} dia${falta === 1 ? "" : "s"}. Combine com a faculdade o termo de realização do estágio.`);
  const base = e.relatorio_em ?? e.inicio;
  const desde = -diasAte(base.slice(0, 10));
  if (desde >= 150) avisos.push("Já faz quase 6 meses desde o início (ou do último relatório). A empresa deve mandar o relatório de atividades à faculdade.");
  return avisos;
}

export function semanasSemAnotar(e: Estagio, horas: HorasSemana[]): number {
  if (e.status !== "aceito") return 0;
  const feitas = new Set(horas.map((h) => h.semana));
  let n = 0;
  const cursor = new Date(segundaDaSemana(new Date(Date.now() - 7 * 86400000)) + "T00:00:00");
  const inicio = segundaDaSemana(new Date(e.inicio + "T00:00:00"));
  for (let i = 0; i < 8; i++) {
    const s = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`;
    if (s < inicio) break;
    if (!feitas.has(s)) n++;
    cursor.setDate(cursor.getDate() - 7);
  }
  return n;
}
