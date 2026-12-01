"use client";

// Mensagens entre contratante e aluno. Tabelas, regras e limites em
// supabase/migrations/20261130210000_mensagens.sql. Só contratante aprovado começa a conversa;
// ninguém vê e-mail nem telefone aqui; só as duas pessoas leem as mensagens.

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { semMigracao } from "./negocios";
import { supabase } from "./supabase";
import { traduzirErro } from "./repositorio";
import { useConta } from "./conta";

export const MAX_MENSAGEM = 2000;

export type Conversa = {
  id: string;
  sou_contratante: boolean;
  outro_id: string;
  outro_nome: string;
  outro_slug: string | null;
  outro_foto: string | null;
  vaga_titulo: string | null;
  ultima_texto: string | null;
  ultima_minha: boolean | null;
  ultima_em: string;
  nao_lidas: number;
  bloqueei: boolean;
  pode_escrever: boolean;
  espera_resposta: boolean;
};

export type Mensagem = { id: number; minha: boolean; texto: string; criada_em: string };

function erroMensagens(e: { message?: string; code?: string }): Error {
  const m = e.message ?? "";
  if (semMigracao(e)) return new Error("As mensagens ainda estão sendo ativadas pela equipe. Tente de novo mais tarde.");
  if (/Espere a resposta/.test(m)) return new Error("Você já mandou 3 mensagens. Espere o aluno responder para continuar.");
  if (/Muitas mensagens/.test(m)) return new Error("Você mandou muitas mensagens em pouco tempo. Espere um pouco e tente de novo.");
  if (/Muitas conversas/.test(m)) return new Error("Você começou muitas conversas hoje. Tente de novo amanhã.");
  if (/Conversa indisponivel/.test(m)) return new Error("Essa conversa não está disponível.");
  if (/Só contratantes aprovados/.test(m)) return new Error("Só contratantes aprovados pela equipe começam conversas. Seu cadastro ainda está em análise.");
  if (/Conta suspensa/.test(m)) return new Error("Sua conta está suspensa pela equipe do Fólium.");
  if (/Aceite os termos/.test(m)) return new Error("Aceite os termos de uso e o código de conduta antes de mandar mensagens.");
  if (/Mensagem vazia/.test(m)) return new Error("Escreva uma mensagem de até 2000 caracteres.");
  return traduzirErro(e);
}

export async function minhasConversas(): Promise<Conversa[]> {
  const sb = supabase();
  if (!sb) return [];
  const { data, error } = await sb.rpc("minhas_conversas");
  if (error) throw erroMensagens(error);
  return (data as Conversa[]) ?? [];
}

export async function lerConversa(id: string): Promise<Mensagem[]> {
  const sb = supabase();
  if (!sb) return [];
  const { data, error } = await sb.rpc("ler_conversa", { p_conversa: id });
  if (error) throw erroMensagens(error);
  return (data as Mensagem[]) ?? [];
}

export async function enviarMensagem(conversa: string, texto: string): Promise<Mensagem> {
  const sb = supabase();
  if (!sb) throw new Error("Banco não configurado");
  const { data, error } = await sb.rpc("enviar_mensagem", { p_conversa: conversa, p_texto: texto.trim() });
  if (error) throw erroMensagens(error);
  return data as Mensagem;
}

/** Contratante aprovado começa a conversa com um aluno. Devolve o id da conversa. */
export async function iniciarConversa(alunoId: string, texto: string, oportunidadeId?: string | null): Promise<string> {
  const sb = supabase();
  if (!sb) throw new Error("Banco não configurado");
  const { data, error } = await sb.rpc("iniciar_conversa", { p_aluno: alunoId, p_texto: texto.trim(), p_oportunidade: oportunidadeId ?? null });
  if (error) throw erroMensagens(error);
  return data as string;
}

export async function bloquearNaConversa(conversa: string, bloquear: boolean) {
  const sb = supabase();
  if (!sb) throw new Error("Banco não configurado");
  const { error } = await sb.rpc("bloquear_na_conversa", { p_conversa: conversa, p_bloquear: bloquear });
  if (error) throw erroMensagens(error);
}

export const AVISO_MENSAGENS_LIDAS = "folium:mensagens-lidas";

/** Número de mensagens novas (o aviso no cabeçalho). Confere ao trocar de página e a cada 2 minutos. */
export function useMensagensNaoLidas() {
  const { conta } = useConta();
  const [n, setN] = useState(0);
  const id = conta?.id;
  const pathname = usePathname() ?? "";
  useEffect(() => {
    const sb = supabase();
    if (!sb || !id) {
      setN(0);
      return;
    }
    let ativo = true;
    const conferir = () => {
      if (document.visibilityState === "hidden") return;
      sb.rpc("mensagens_nao_lidas").then(({ data, error }) => {
        if (ativo) setN(error || typeof data !== "number" ? 0 : data);
      }, () => ativo && setN(0));
    };
    conferir();
    const t = window.setInterval(conferir, 120000);
    window.addEventListener(AVISO_MENSAGENS_LIDAS, conferir);
    return () => {
      ativo = false;
      window.clearInterval(t);
      window.removeEventListener(AVISO_MENSAGENS_LIDAS, conferir);
    };
  }, [id, pathname]);
  return n;
}
