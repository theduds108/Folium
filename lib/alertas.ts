"use client";

// Alertas de vagas por e-mail (01/12/2026). Tabelas e funções em supabase/migrations/20261130210000_alertas_vagas.sql.
// Começa desligado para todo mundo; a pessoa liga, escolhe a frequência e pode desligar a qualquer hora.
// O e-mail só leva o que combina com o perfil dela (mesma conta do selo "Combina" nas vagas).

import { semMigracao } from "./negocios";
import { traduzirErro } from "./repositorio";
import { supabase } from "./supabase";

export type FrequenciaAlerta = "desligado" | "diario" | "semanal";
export type ExigenciaAlerta = "combina" | "combina_muito";

export type PreferenciasAlertas = {
  frequencia: FrequenciaAlerta;
  exigencia: ExigenciaAlerta;
  /** O serviço de envio já foi ligado pela equipe? Antes disso, nada sai (a escolha fica guardada). */
  servicoLigado: boolean;
  ultimoEnvioEm: string | null;
};

export const PADRAO_ALERTAS: PreferenciasAlertas = { frequencia: "desligado", exigencia: "combina", servicoLigado: false, ultimoEnvioEm: null };

type Linha = { frequencia?: FrequenciaAlerta; exigencia?: ExigenciaAlerta; servico_ligado?: boolean; ultimo_envio_em?: string | null } | null;

function ler(d: Linha): PreferenciasAlertas {
  return {
    frequencia: d?.frequencia ?? "desligado",
    exigencia: d?.exigencia ?? "combina",
    servicoLigado: !!d?.servico_ligado,
    ultimoEnvioEm: d?.ultimo_envio_em ?? null,
  };
}

/** Preferências de quem está logado. null = o SQL dos alertas ainda não foi rodado. */
export async function minhasPreferenciasAlertas(): Promise<PreferenciasAlertas | null> {
  const sb = supabase();
  if (!sb) return PADRAO_ALERTAS;
  const { data, error } = await sb.rpc("minhas_preferencias_alertas");
  if (error) {
    if (semMigracao(error)) return null;
    throw traduzirErro(error);
  }
  return ler(data as Linha);
}

export async function salvarPreferenciasAlertas(frequencia: FrequenciaAlerta, exigencia: ExigenciaAlerta): Promise<PreferenciasAlertas> {
  const sb = supabase();
  if (!sb) return { ...PADRAO_ALERTAS, frequencia, exigencia }; // modo demonstração: não guarda nada
  const { data, error } = await sb.rpc("salvar_preferencias_alertas", { p_frequencia: frequencia, p_exigencia: exigencia });
  if (error) {
    if (semMigracao(error)) throw new Error("Os alertas ainda não foram ligados no banco. Avise a equipe do Fólium.");
    throw traduzirErro(error);
  }
  return ler(data as Linha);
}

/** "Parar de receber" do e-mail: funciona sem login, só com o código que vem no link. */
export async function pararDeReceberAlertas(token: string): Promise<"desligado" | "invalido" | "erro"> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token)) return "invalido";
  const sb = supabase();
  if (!sb) return "invalido";
  const { data, error } = await sb.rpc("descadastrar_alertas", { p_token: token });
  if (error) return "erro";
  return data ? "desligado" : "invalido";
}
