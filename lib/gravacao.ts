// Gravação resistente a falhas passageiras: login vencido, internet oscilando, servidor demorando.
//
// Por que existe: o cliente do Supabase, quando não consegue renovar o login (internet caiu na
// hora da renovação, aba ficou horas parada, relógio do celular adiantado), manda a gravação
// SEM login, como visitante. O banco então recusa ("permissão", "JWT expired") e o aluno via um
// erro estranho que "acontecia sozinho". Aqui a gravação confere o login antes, renova quando
// precisa, põe prazo em cada pedido e tenta de novo quando a falha é passageira.

import type { SupabaseClient } from "@supabase/supabase-js";

/** Quanto esperar a resposta do banco antes de desistir do pedido (internet lenta de celular). */
export const PRAZO_MS = 20_000;
/** Tentativas no total (a primeira + novas tentativas). */
export const TENTATIVAS = 3;

export type Resposta = { error: { message?: string; code?: string } | null; status?: number };

export const MSG_SESSAO =
  "Sua sessão expirou e não deu para salvar. Entre de novo na sua conta: o que você preencheu fica guardado neste aparelho e volta quando você abrir o editor.";
export const MSG_REDE =
  "A conexão caiu e não deu para salvar, mesmo tentando de novo. Nada se perdeu: o que você preencheu fica guardado neste aparelho. Confira a internet e clique em Salvar de novo.";

/** Login vencido ou ausente: a pessoa precisa entrar de novo. */
export class ErroSessao extends Error {
  constructor() {
    super(MSG_SESSAO);
    this.name = "ErroSessao";
  }
}

/** Internet ou servidor falhou em todas as tentativas. */
export class ErroRede extends Error {
  constructor() {
    super(MSG_REDE);
    this.name = "ErroRede";
  }
}

/**
 * Classifica a falha de um pedido ao banco.
 * - "login": o banco não reconheceu o login (venceu, ou o pedido foi sem login).
 * - "rede": internet caiu, demorou demais ou o servidor oscilou; vale tentar de novo.
 * - null: deu certo, ou é um erro de verdade (regra do banco, limite do plano…), que não melhora tentando.
 */
export function tipoFalha(r: Resposta): "login" | "rede" | null {
  const e = r.error;
  if (!e) return null;
  const msg = e.message ?? "";
  const code = e.code ?? "";
  // PostgREST: 401 = sem login válido (PGRST301 token inválido, PGRST303 token vencido).
  if (r.status === 401 || /^PGRST30\d$/.test(code) || /jwt/i.test(msg) || /Entre na sua conta/i.test(msg)) return "login";
  // Prazo do banco estourado (57014) ou do navegador (AbortError/TimeoutError).
  if (code === "57014" || /abort|timeout|timed out/i.test(msg)) return "rede";
  // Sem resposta: "Failed to fetch" (Chrome), "Load failed" (Safari/iPhone), "NetworkError" (Firefox).
  if (r.status === 0 || /failed to fetch|load failed|networkerror|network request failed/i.test(msg)) return "rede";
  if (r.status === 408 || r.status === 429 || (r.status !== undefined && r.status >= 500)) return "rede";
  return null;
}

/** Sinal que cancela o pedido depois do prazo (com reserva para navegadores sem AbortSignal.timeout). */
export function sinalComPrazo(ms = PRAZO_MS): AbortSignal {
  if (typeof AbortSignal !== "undefined" && "timeout" in AbortSignal) return AbortSignal.timeout(ms);
  const c = new AbortController();
  setTimeout(() => c.abort(), ms);
  return c.signal;
}

const esperar = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

/**
 * Confere se há login válido para gravar; renova se estiver para vencer (ou se `renovar`).
 * Devolve "ok" ou "rede" (não deu para falar com o servidor de login). Lança ErroSessao quando o
 * login acabou de vez (a pessoa saiu em outro lugar, a conta foi trocada, a renovação foi recusada).
 */
export async function conferirLogin(sb: SupabaseClient, renovar = false): Promise<"ok" | "rede"> {
  const atual = await sb.auth.getSession();
  let sessao = atual.data.session;
  let erro = atual.error;
  const restaMs = sessao?.expires_at ? sessao.expires_at * 1000 - Date.now() : 0;
  if (sessao && (renovar || restaMs < 60_000)) {
    const r = await sb.auth.refreshSession();
    sessao = r.data.session;
    erro = r.error;
  }
  if (sessao) return "ok";
  if (erro && (erro.name === "AuthRetryableFetchError" || /fetch|network|load failed|timeout/i.test(erro.message))) return "rede";
  // Esquece o login que não vale mais (só neste aparelho): senão /entrar acharia que a pessoa ainda
  // está logada e a mandaria de volta para o editor, sem conseguir entrar de novo.
  await sb.auth.signOut({ scope: "local" }).catch(() => {});
  throw new ErroSessao();
}

/**
 * Faz um pedido ao banco garantindo o login antes, com prazo, e tenta de novo (até TENTATIVAS)
 * quando a falha é passageira. Antes de cada nova tentativa (e da pausa) chama `antesDeTentarDeNovo`
 * (ex.: avisar a tela, ou conferir o que já foi gravado para não duplicar).
 * Devolve a última resposta; se todas as tentativas falharam por login ou internet, lança
 * ErroSessao ou ErroRede, com texto pronto para mostrar.
 */
export async function comNovasTentativas<R extends Resposta>(
  sb: SupabaseClient,
  fazer: (sinal: AbortSignal) => PromiseLike<R>,
  antesDeTentarDeNovo?: (motivo: "login" | "rede") => void | Promise<void>,
): Promise<R> {
  let renovar = false;
  let ultima: "login" | "rede" = "rede";
  for (let n = 1; n <= TENTATIVAS; n++) {
    if (n > 1) {
      await antesDeTentarDeNovo?.(ultima);
      await esperar(700 * (n - 1));
    }
    if ((await conferirLogin(sb, renovar)) === "rede") {
      ultima = "rede";
      continue;
    }
    const r = await fazer(sinalComPrazo());
    const tipo = tipoFalha(r);
    if (!tipo) return r;
    ultima = tipo;
    renovar = tipo === "login";
  }
  throw ultima === "login" ? new ErroSessao() : new ErroRede();
}
