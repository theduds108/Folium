/**
 * Novidades do app: o que mudou no Fólium, em linguagem simples.
 *
 * Há dois jeitos de avisar o pessoal de uma melhoria nova:
 * 1. Pelo painel da equipe (/equipe, aba "Novidades"), sem mexer em código. Fica na tabela "novidades"
 *    (SQL 20261201190000_novidades.sql) e aparece aqui junto com a lista abaixo.
 * 2. No código, acrescentando um item NO TOPO da lista abaixo (mais recente primeiro).
 *
 * Quem ainda não viu ganha o selo "Novo" no menu ☰ e a página /novidades mostra o histórico,
 * agrupado por dia. Nada de pop-up.
 *
 * Regras: `id` único e nunca reaproveitado; `data` no formato AAAA-MM-DD; texto curto,
 * sem termos técnicos. Mudanças que são só da equipe (painel interno) NÃO entram aqui.
 */

import { semMigracao } from "./negocios";
import { traduzirErro } from "./repositorio";
import { supabase } from "./supabase";

export type Publico = "todos" | "colaborador" | "contratante";

export type Novidade = {
  id: string;
  /** AAAA-MM-DD */
  data: string;
  titulo: string;
  texto: string;
  /** Quem vê. "todos" inclui visitantes. */
  para: Publico;
  /** Página interna onde a pessoa experimenta a novidade (abre na mesma aba). */
  link?: { href: string; rotulo: string };
};

export const NOVIDADES: Novidade[] = [
  // ---- 01/12/2026 (Premium: lista de espera, liberação manual)
  {
    id: "2026-12-01-premium-estatisticas-semanas",
    data: "2026-12-01",
    titulo: "Premium: visitas semana a semana",
    texto:
      "No seu portfólio em números, quem for Premium vê um gráfico das últimas 8 semanas, com a parte das visitas que veio de contratantes. São só números: nunca aparece quem visitou.",
    para: "colaborador",
    link: { href: "/planos/", rotulo: "Ver o Premium" },
  },
  {
    id: "2026-12-01-premium-selo-apoiador",
    data: "2026-12-01",
    titulo: "Premium: selo Apoiador no portfólio",
    texto:
      "Quem tem o Premium ganha o selo “Apoiador Premium” e uma moldura cobre na foto do portfólio, visíveis para quem está logado. A ordem da lista de Talentos não muda por causa disso.",
    para: "todos",
    link: { href: "/planos/", rotulo: "Ver os planos" },
  },
  {
    id: "2026-12-01-premium-filtros-avancados",
    data: "2026-12-01",
    titulo: "Premium: filtros avançados nos talentos",
    texto:
      "Contratantes Premium filtram a busca por portfólio completo, com recomendação, com 3 trabalhos ou mais e por quem aceita estágio. A ordem da lista continua a mesma para todos.",
    para: "contratante",
    link: { href: "/talentos/", rotulo: "Ver talentos" },
  },
  {
    id: "2026-12-01-premium-resumo-vaga",
    data: "2026-12-01",
    titulo: "Premium: resumo de cada vaga",
    texto:
      "Ao abrir os candidatos de uma vaga, o Premium vê quantos estão em cada etapa e de quais cursos eles vêm. Também sobe para 40 o limite de conversas novas por dia (no grátis são 20).",
    para: "contratante",
    link: { href: "/painel/", rotulo: "Ver meu painel" },
  },
  // ---- 01/12/2026
  {
    id: "2026-12-01-ordem-talentos",
    data: "2026-12-01",
    titulo: "Ordem de Talentos mais justa",
    texto:
      "A ordem da lista de Talentos não muda mais quando alguém edita o perfil. Quem acabou de chegar não perde a posição por causa de uma pequena alteração.",
    para: "todos",
    link: { href: "/talentos/", rotulo: "Ver talentos" },
  },
  {
    id: "2026-12-01-candidatura-um-clique",
    data: "2026-12-01",
    titulo: "Candidatura com um clique",
    texto:
      "Gostou de uma vaga? É só tocar em Candidatar: a empresa recebe o seu portfólio. Em Minhas candidaturas você acompanha cada etapa (enviada, vista, em processo ou encerrada) e o menu avisa quando algo muda.",
    para: "colaborador",
    link: { href: "/candidaturas/", rotulo: "Ver minhas candidaturas" },
  },
  {
    id: "2026-12-01-candidatos-no-painel",
    data: "2026-12-01",
    titulo: "Candidatos de cada vaga num só lugar",
    texto:
      "No seu painel, cada vaga mostra quem se candidatou, com o portfólio a um toque. Você coloca a pessoa em processo ou encerra com um motivo pronto, e o aluno fica sabendo sem precisar de mensagem.",
    para: "contratante",
    link: { href: "/painel/", rotulo: "Abrir meu painel" },
  },
  {
    id: "2026-12-01-alertas-vagas",
    data: "2026-12-01",
    titulo: "Aviso de vagas por e-mail",
    texto:
      "Se quiser, o Fólium te manda por e-mail as vagas que combinam com você. Você escolhe a frequência (Toda semana é a recomendada), nunca passa de 3 e-mails por semana e todo e-mail tem o link Parar de receber.",
    para: "colaborador",
    link: { href: "/alertas/", rotulo: "Escolher meus avisos" },
  },
  {
    id: "2026-12-01-estagios",
    data: "2026-12-01",
    titulo: "Estágio organizado do começo ao fim",
    texto:
      "Empresa e aluno registram o estágio juntos: um modelo de termo pronto para imprimir, o aceite do aluno, quem já assinou e as horas de cada semana. O documento oficial continua sendo o da sua faculdade.",
    para: "todos",
    link: { href: "/estagios/", rotulo: "Ver estágios" },
  },
  {
    id: "2026-12-01-favoritos",
    data: "2026-12-01",
    titulo: "Talentos favoritos",
    texto:
      "Toque na estrela para guardar um talento e encontre todos no seu painel, com uma anotação que só você vê. Recurso do plano Premium.",
    para: "contratante",
    link: { href: "/talentos/", rotulo: "Ver talentos" },
  },
  {
    id: "2026-12-01-recomendacoes-linkedin",
    data: "2026-12-01",
    titulo: "Recomendações de professores e colegas",
    texto:
      "Peça a um professor ou colega para escrever uma recomendação: você manda um link, a pessoa escreve sem criar conta e só aparece no seu portfólio o que você aprovar.",
    para: "colaborador",
    link: { href: "/meu-perfil/", rotulo: "Pedir uma recomendação" },
  },
  {
    id: "2026-12-01-importar-linkedin",
    data: "2026-12-01",
    titulo: "Importar currículo ou LinkedIn",
    texto:
      "Não precisa digitar tudo de novo: envie o PDF do seu currículo ou do seu LinkedIn, ou cole o texto, e o portfólio já sai preenchido. Você confere antes de salvar.",
    para: "colaborador",
    link: { href: "/meu-perfil/", rotulo: "Abrir meu portfólio" },
  },
  {
    id: "2026-12-01-empresas-parceiras",
    data: "2026-12-01",
    titulo: "Empresas parceiras na página inicial",
    texto:
      "As empresas que trabalham com o Fólium agora aparecem com logo e depoimento na página inicial e em Parcerias. Só entra quem autorizou.",
    para: "todos",
    link: { href: "/parcerias/", rotulo: "Ver parcerias" },
  },
  {
    id: "2026-12-01-acessibilidade",
    data: "2026-12-01",
    titulo: "Mais fácil de usar para todo mundo",
    texto:
      "Botões maiores para tocar no celular, cores com mais contraste e um atalho Pular para o conteúdo para quem navega pelo teclado ou com leitor de tela.",
    para: "todos",
  },
  {
    id: "2026-12-01-formacao",
    data: "2026-12-01",
    titulo: "Sua formação fica salva",
    texto: "Corrigimos um problema que às vezes apagava o grau e o início do curso ao salvar outra parte do portfólio.",
    para: "colaborador",
    link: { href: "/meu-perfil/", rotulo: "Conferir minha formação" },
  },
  // ---- 30/11/2026
  {
    id: "2026-11-30-mensagens",
    data: "2026-11-30",
    titulo: "Mensagens dentro do Fólium",
    texto:
      "Empresas aprovadas pela equipe podem conversar com os alunos aqui mesmo, sem trocar telefone. Se algo parecer estranho, dá para denunciar ou bloquear a conversa a qualquer momento.",
    para: "todos",
    link: { href: "/mensagens/", rotulo: "Abrir mensagens" },
  },
  {
    id: "2026-11-30-pesquisa",
    data: "2026-11-30",
    titulo: "Pesquisa de satisfação",
    texto:
      "Agora você pode contar em poucos cliques como está sendo o Fólium. Se quiser, autoriza que seu comentário vire um depoimento, e só aparece no site com o seu aval.",
    para: "todos",
    link: { href: "/feedback", rotulo: "Responder à pesquisa" },
  },
  {
    id: "2026-11-30-parcerias",
    data: "2026-11-30",
    titulo: "Página de parcerias",
    texto: "Uma página nova mostra quem está com o Fólium e como instituições e empresas podem fazer parte.",
    para: "todos",
    link: { href: "/parcerias", rotulo: "Ver parcerias" },
  },
  {
    id: "2026-11-30-link-pdf",
    data: "2026-11-30",
    titulo: "Link próprio e PDF do portfólio",
    texto:
      "Seu portfólio ganhou um link curto, bom para o currículo e o LinkedIn, e dá para baixar tudo em PDF, com a marca do Fólium e um QR para o link.",
    para: "colaborador",
    link: { href: "/meu-perfil", rotulo: "Ver meu portfólio" },
  },
  {
    id: "2026-11-30-selo-completo",
    data: "2026-11-30",
    titulo: "Selo “Portfólio completo”",
    texto:
      "Um medidor mostra o que falta no seu portfólio, com atalho para cada ficha. Quando tudo estiver preenchido, você ganha o selo, que também aparece para quem busca talentos.",
    para: "colaborador",
    link: { href: "/meu-perfil", rotulo: "Ver o medidor" },
  },
  {
    id: "2026-11-30-vagas-recomendadas",
    data: "2026-11-30",
    titulo: "Vagas recomendadas",
    texto: "O mural agora destaca as vagas que combinam com o seu curso e os seus serviços, para você achar mais rápido.",
    para: "colaborador",
    link: { href: "/oportunidades", rotulo: "Ver vagas" },
  },
  {
    id: "2026-11-30-fotos",
    data: "2026-11-30",
    titulo: "Fotos de volta nos cartões",
    texto: "Corrigimos um problema que escondia algumas fotos de perfil, com o enquadramento escolhido, na busca de talentos.",
    para: "todos",
    link: { href: "/talentos", rotulo: "Ver talentos" },
  },
];

/** O selo "Novo" só vale para novidades destes últimos dias: quem chega agora não recebe uma pilha de avisos antigos. */
export const DIAS_NOVA = 21;

export const NOME_PUBLICO: Record<Publico, string> = {
  todos: "Para todos",
  colaborador: "Para alunos",
  contratante: "Para contratantes",
};

/** Só endereço interno do Fólium ("/talentos", "/meu-perfil/"...). Igual à regra do banco. */
export function linkInterno(href: string): boolean {
  return /^\/[A-Za-z0-9/_?=&#.-]*$/.test(href) && !href.startsWith("//") && href.length <= 120;
}

/** Junta as do código com as da equipe, mais recentes primeiro (no mesmo dia, as da equipe vêm antes). */
export function juntarNovidades(daEquipe: Novidade[], doCodigo: Novidade[] = NOVIDADES): Novidade[] {
  const vistos = new Set<string>();
  return [...daEquipe, ...doCodigo]
    .filter((n) => (vistos.has(n.id) ? false : (vistos.add(n.id), true)))
    .map((n, i) => ({ n, i }))
    .sort((a, b) => (a.n.data === b.n.data ? a.i - b.i : a.n.data < b.n.data ? 1 : -1))
    .map(({ n }) => n);
}

export function filtrarPara(lista: Novidade[], tipo: Publico | null | undefined): Novidade[] {
  return lista.filter((n) => n.para === "todos" || n.para === tipo);
}

export function novidadesPara(tipo: Publico | null | undefined): Novidade[] {
  return filtrarPara(NOVIDADES, tipo);
}

/** Agrupa por dia, na ordem em que a lista já vem. */
export function porDia(lista: Novidade[]): { data: string; itens: Novidade[] }[] {
  const grupos: { data: string; itens: Novidade[] }[] = [];
  for (const n of lista) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.data === n.data) ultimo.itens.push(n);
    else grupos.push({ data: n.data, itens: [n] });
  }
  return grupos;
}

/** Dias entre a data da novidade (AAAA-MM-DD) e hoje. */
export function diasDesde(iso: string, hoje = new Date()): number {
  const [a, m, d] = iso.split("-").map(Number);
  const dia = new Date(a!, (m ?? 1) - 1, d ?? 1);
  const zero = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  return Math.round((zero.getTime() - dia.getTime()) / 86_400_000);
}

type LinhaBanco = { id: string; data: string; titulo: string; texto: string; para: Publico; link_href: string | null; link_rotulo: string | null };

const deLinha = (l: LinhaBanco): Novidade => ({
  id: "eq-" + l.id,
  data: String(l.data).slice(0, 10),
  titulo: l.titulo,
  texto: l.texto,
  para: (["todos", "colaborador", "contratante"] as const).includes(l.para) ? l.para : "todos",
  ...(l.link_href && l.link_rotulo && linkInterno(l.link_href) ? { link: { href: l.link_href, rotulo: l.link_rotulo } } : {}),
});

let cache: Promise<Novidade[]> | null = null;

/** Novidades publicadas pela equipe. Vazio sem banco, sem o SQL ou se a internet falhar (fica só a lista do código). */
export function novidadesDaEquipe(recarregar = false): Promise<Novidade[]> {
  if (cache && !recarregar) return cache;
  const sb = supabase();
  if (!sb) return Promise.resolve([]);
  cache = Promise.resolve(sb.rpc("novidades_publicas"))
    .then(({ data, error }) => (error ? [] : ((data as LinhaBanco[] | null) ?? []).filter((l) => l && l.id && l.titulo).map(deLinha)))
    .catch(() => [] as Novidade[]);
  cache.then((l) => { if (!l.length) cache = null; });
  return cache;
}

// ---- Equipe -------------------------------------------------------------------------------

export type NovidadeEquipe = LinhaBanco & { publicada: boolean; criado_em: string; atualizado_em: string };

export type RascunhoNovidade = {
  id?: string;
  data: string;
  titulo: string;
  texto: string;
  para: Publico;
  link_href: string;
  link_rotulo: string;
  publicada: boolean;
};

export const LIMITES_NOVIDADE = { titulo: 80, texto: 400, rotulo: 40, href: 120 };

export const SQL_NOVIDADES = "Falta rodar o SQL 20261201190000_novidades.sql no Supabase.";

/** Páginas que fazem sentido como destino de uma novidade (a equipe também pode escrever outro endereço interno). */
export const PAGINAS_LINK: { href: string; nome: string }[] = [
  { href: "/", nome: "Início" },
  { href: "/talentos/", nome: "Talentos" },
  { href: "/oportunidades/", nome: "Vagas" },
  { href: "/meu-perfil/", nome: "Meu portfólio" },
  { href: "/painel/", nome: "Painel do contratante" },
  { href: "/publicar/", nome: "Publicar vaga" },
  { href: "/candidaturas/", nome: "Minhas candidaturas" },
  { href: "/mensagens/", nome: "Mensagens" },
  { href: "/estagios/", nome: "Estágios" },
  { href: "/alertas/", nome: "Avisos de vagas" },
  { href: "/jornal/", nome: "Jornal" },
  { href: "/planos/", nome: "Planos" },
  { href: "/parcerias/", nome: "Parcerias" },
  { href: "/feedback/", nome: "Feedback e pesquisa" },
  { href: "/guia/", nome: "Guia" },
];

/** Todas, inclusive rascunhos (o banco só entrega para a equipe). null = SQL ainda não rodado. */
export async function equipeNovidades(): Promise<NovidadeEquipe[] | null> {
  const sb = supabase();
  if (!sb) throw new Error("Banco não configurado");
  const { data, error } = await sb
    .from("novidades")
    .select("id, data, titulo, texto, para, link_href, link_rotulo, publicada, criado_em, atualizado_em")
    .order("data", { ascending: false })
    .order("criado_em", { ascending: false });
  if (error) {
    if (semMigracao(error)) return null;
    throw traduzirErro(error);
  }
  return (data as NovidadeEquipe[]) ?? [];
}

/** Confere antes de mandar ao banco, com mensagens que a equipe entende. Vazio = tudo certo. */
export function conferirNovidade(r: RascunhoNovidade): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.data)) return "Escolha a data da novidade.";
  if (r.titulo.trim().length < 3) return "Escreva um título (pelo menos 3 letras).";
  if (r.texto.trim().length < 10) return "Escreva o texto da novidade (pelo menos 10 letras).";
  const href = r.link_href.trim(), rotulo = r.link_rotulo.trim();
  if (href && !linkInterno(href)) return "O link precisa ser uma página do Fólium, começando com / (ex.: /talentos/).";
  if (href && rotulo.length < 2) return "Escreva o texto do botão do link (ex.: Ver talentos).";
  if (!href && rotulo) return "Escolha a página do link ou apague o texto do botão.";
  return "";
}

export async function equipeSalvarNovidade(r: RascunhoNovidade): Promise<void> {
  const sb = supabase();
  if (!sb) throw new Error("Banco não configurado");
  const href = r.link_href.trim();
  const linha = {
    data: r.data,
    titulo: r.titulo.trim().slice(0, LIMITES_NOVIDADE.titulo),
    texto: r.texto.trim().slice(0, LIMITES_NOVIDADE.texto),
    para: r.para,
    link_href: href || null,
    link_rotulo: href ? r.link_rotulo.trim().slice(0, LIMITES_NOVIDADE.rotulo) : null,
    publicada: r.publicada,
  };
  const { error } = r.id
    ? await sb.from("novidades").update(linha).eq("id", r.id)
    : await sb.from("novidades").insert(linha);
  if (error) throw semMigracao(error) ? new Error(SQL_NOVIDADES) : traduzirErro(error);
  novidadesDaEquipe(true);
}

export async function equipeExcluirNovidade(id: string): Promise<void> {
  const sb = supabase();
  if (!sb) throw new Error("Banco não configurado");
  const { error } = await sb.from("novidades").delete().eq("id", id);
  if (error) throw semMigracao(error) ? new Error(SQL_NOVIDADES) : traduzirErro(error);
  novidadesDaEquipe(true);
}
