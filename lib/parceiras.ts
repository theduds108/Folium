"use client";

// Empresas parceiras (30/11/2026): logos e depoimentos de empresas que AUTORIZARAM aparecer no site.
// Tabela, regras de acesso e funções em supabase/migrations/20261130210000_empresas_parceiras.sql.

import { conferirLogin } from "./gravacao";
import { semMigracao } from "./negocios";
import { traduzirErro } from "./repositorio";
import { supabase } from "./supabase";
import { ErroFoto, identificarFormato, mb, verificarArquivo } from "./validarFoto";

export const SQL_PARCEIRAS = "Falta rodar o SQL 20261130210000_empresas_parceiras.sql no Supabase.";

/** O que qualquer visitante vê: só empresas autorizadas, sem o registro da autorização. */
export type ParceiraPublica = { nome: string; logo_url: string | null; depoimento: string; depoimento_autor: string };

export type ParceiraEquipe = ParceiraPublica & {
  id: string;
  autorizado: boolean;
  autorizacao_registro: string;
  autorizado_em: string | null;
  ordem: number;
  criado_em: string;
};

export type RascunhoParceira = {
  id?: string;
  nome: string;
  logo_url: string;
  depoimento: string;
  depoimento_autor: string;
  autorizado: boolean;
  autorizacao_registro: string;
  ordem?: number;
};

export const LIMITES_PARCEIRA = { nome: 80, depoimento: 400, autor: 100, registro: 300 };

/** Empresas autorizadas, na ordem da equipe. Vazio sem banco, sem SQL ou sem nenhuma autorizada. */
export async function parceirasPublicas(): Promise<ParceiraPublica[]> {
  const sb = supabase();
  if (!sb) return [];
  const { data, error } = await sb.rpc("parceiras_publicas");
  if (error) return [];
  return ((data as ParceiraPublica[] | null) ?? []).filter((p) => p && p.nome);
}

// ---- Equipe -------------------------------------------------------------------------------

/** Todas as empresas (o banco só entrega para quem está na equipe). null = SQL ainda não rodado. */
export async function equipeParceiras(): Promise<ParceiraEquipe[] | null> {
  const sb = supabase();
  if (!sb) throw new Error("Banco não configurado");
  const { data, error } = await sb
    .from("empresas_parceiras")
    .select("id, nome, logo_url, depoimento, depoimento_autor, autorizado, autorizacao_registro, autorizado_em, ordem, criado_em")
    .order("ordem", { ascending: true })
    .order("criado_em", { ascending: true });
  if (error) {
    if (semMigracao(error)) return null;
    throw traduzirErro(error);
  }
  return (data as ParceiraEquipe[]) ?? [];
}

export async function equipeSalvarParceira(p: RascunhoParceira): Promise<void> {
  const sb = supabase();
  if (!sb) throw new Error("Banco não configurado");
  const linha = {
    nome: p.nome.trim().slice(0, LIMITES_PARCEIRA.nome),
    logo_url: p.logo_url || null,
    depoimento: p.depoimento.trim().slice(0, LIMITES_PARCEIRA.depoimento),
    depoimento_autor: p.depoimento_autor.trim().slice(0, LIMITES_PARCEIRA.autor),
    autorizado: p.autorizado,
    autorizacao_registro: p.autorizacao_registro.trim().slice(0, LIMITES_PARCEIRA.registro),
    ...(p.ordem !== undefined ? { ordem: p.ordem } : {}),
  };
  const { error } = p.id
    ? await sb.from("empresas_parceiras").update(linha).eq("id", p.id)
    : await sb.from("empresas_parceiras").insert(linha);
  if (error) throw semMigracao(error) ? new Error(SQL_PARCEIRAS) : traduzirErro(error);
}

/** Grava a ordem da lista como está (depois das setas ↑ ↓ do painel). */
export async function equipeReordenarParceiras(lista: { id: string }[]): Promise<void> {
  const sb = supabase();
  if (!sb) throw new Error("Banco não configurado");
  for (const [i, p] of lista.entries()) {
    const { error } = await sb.from("empresas_parceiras").update({ ordem: (i + 1) * 10 }).eq("id", p.id);
    if (error) throw semMigracao(error) ? new Error(SQL_PARCEIRAS) : traduzirErro(error);
  }
}

/** Logos são pequenos e às vezes têm fundo transparente: regras próprias, diferentes das fotos. */
export const LOGO = { ladoMinimo: 40, ladoMaximo: 600, pesoMB: 2 };

/**
 * Prepara o logo no navegador e envia para fotos/<id de quem enviou>/. A imagem é redesenhada em PNG
 * (mantém a transparência e descarta qualquer coisa escondida no arquivo original) e reduzida a 600 px.
 */
export async function enviarLogo(userId: string, arquivo: File): Promise<string> {
  const sb = supabase();
  if (!sb) throw new Error("Banco não configurado");
  const formato = identificarFormato(new Uint8Array(await arquivo.slice(0, 512).arrayBuffer()));
  if (formato === "svg") throw new ErroFoto("Logo em SVG não é aceito. Exporte o logo em PNG (de preferência com fundo transparente).", "formato");
  verificarArquivo(arquivo.size, formato);
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(arquivo);
  } catch {
    throw new ErroFoto("Não consegui abrir essa imagem. Use o logo em PNG ou JPG.", "ilegivel");
  }
  try {
    const { width: l, height: a } = bitmap;
    if (Math.min(l, a) < LOGO.ladoMinimo) throw new ErroFoto(`O logo é pequeno demais (${l}×${a} px). Use um com pelo menos ${LOGO.ladoMinimo} px no menor lado.`, "pequena");
    const escala = Math.min(1, LOGO.ladoMaximo / Math.max(l, a));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(l * escala));
    canvas.height = Math.max(1, Math.round(a * escala));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new ErroFoto("O navegador não conseguiu preparar o logo. Tente em outro navegador.", "ilegivel");
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/png"));
    if (!blob) throw new ErroFoto("O navegador não conseguiu preparar o logo. Tente em outro navegador.", "ilegivel");
    if (blob.size > LOGO.pesoMB * 1024 * 1024) throw new ErroFoto(`O logo ficou com ${mb(blob.size)} (limite ${LOGO.pesoMB} MB). Use uma versão mais simples.`, "peso");
    await conferirLogin(sb);
    const caminho = `${userId}/logo-${crypto.randomUUID()}.png`;
    const { error } = await sb.storage.from("fotos").upload(caminho, blob, { contentType: "image/png" });
    if (error) throw traduzirErro(error);
    return sb.storage.from("fotos").getPublicUrl(caminho).data.publicUrl;
  } finally {
    bitmap.close();
  }
}

export async function equipeExcluirParceira(id: string): Promise<void> {
  const sb = supabase();
  if (!sb) throw new Error("Banco não configurado");
  const { data, error } = await sb.from("empresas_parceiras").delete().eq("id", id).select("id");
  if (error) throw semMigracao(error) ? new Error(SQL_PARCEIRAS) : traduzirErro(error);
  if (!data?.length) throw new Error(`Não deu para excluir. ${SQL_PARCEIRAS}`);
}
