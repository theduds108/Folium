/**
 * Link curto do portfólio: /p/<endereço>, para pôr no currículo, no LinkedIn e no PDF.
 * Na Vercel, o vercel.json manda /p/<endereço> para a página /perfil/ sem mudar o que aparece
 * na barra do navegador; a página lê o endereço do caminho.
 * O endereço (slug) é o do portfólio, feito a partir do nome. Nunca é o nome de usuário do login.
 * Quem não tem conta só vê o portfólio se o aluno ligou o "Link público para clientes".
 */

/** Mesmo formato dos endereços criados pelo site (letras minúsculas, números e hífens). */
const ENDERECO_VALIDO = /^[a-z0-9][a-z0-9-]{1,79}$/;

export function caminhoCurto(slug: string) {
  return `/p/${encodeURIComponent(slug)}`;
}

/** Link completo, com o domínio de onde o site está aberto. */
export function linkCurto(slug: string) {
  const origem = typeof window === "undefined" ? "" : window.location.origin;
  return `${origem}${caminhoCurto(slug)}`;
}

/** O link sem "https://", do jeito que fica bonito impresso ou no currículo. */
export function linkCurtoLegivel(slug: string) {
  return linkCurto(slug).replace(/^https?:\/\//, "");
}

/** Endereço do portfólio quando a página foi aberta pelo link curto (/p/<endereço>); vazio se não for. */
export function enderecoDoCaminho(caminho: string) {
  const m = /^\/p\/([^/]+)\/?$/.exec(caminho);
  if (!m) return "";
  let slug = "";
  try {
    slug = decodeURIComponent(m[1]!).toLowerCase();
  } catch {
    return "";
  }
  return ENDERECO_VALIDO.test(slug) ? slug : "";
}
