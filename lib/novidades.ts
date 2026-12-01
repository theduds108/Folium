/**
 * Novidades do app: o que mudou no Fólium, em linguagem simples.
 *
 * Para avisar o pessoal de uma melhoria nova, é só acrescentar um item NO TOPO da lista
 * abaixo (mais recente primeiro). Quem ainda não viu ganha o selo "Novo" no menu ☰
 * e a página /novidades mostra o histórico. Nada de pop-up.
 *
 * Regras: `id` único e nunca reaproveitado; `data` no formato AAAA-MM-DD; texto curto,
 * sem termos técnicos. Mudanças que são só da equipe (painel interno) NÃO entram aqui.
 */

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
  {
    id: "2026-12-01-recomendacoes-linkedin",
    data: "2026-12-01",
    titulo: "Recomendações e importar do LinkedIn",
    texto:
      "Peça a um professor ou colega para escrever uma recomendação: você manda um link, a pessoa escreve sem criar conta e só aparece no portfólio o que você aprovar. E agora dá para preencher o portfólio com o PDF do seu LinkedIn.",
    para: "colaborador",
    link: { href: "/meu-perfil/", rotulo: "Abrir meu portfólio" },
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

export function novidadesPara(tipo: Publico | null | undefined): Novidade[] {
  return NOVIDADES.filter((n) => n.para === "todos" || n.para === tipo);
}
