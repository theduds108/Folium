import type { Aluno } from "@/lib/data";

/**
 * O que conta para o selo "Portfólio completo". A mesma lista serve ao medidor do editor
 * (com o que falta e a ficha onde preencher) e ao selo do perfil público.
 *
 * `null` = quem está vendo não tem acesso ao dado (sem conta, pelo link público, não vêm contatos,
 * certificados, experiências nem links; o contratante em análise não vê contatos nem certificados). Nesse caso o item não é cobrado: o selo
 * nunca revela nada escondido, só confere o que a pessoa já pode ver.
 */
export type DadosCompletude = {
  foto: string;
  titulo: string;
  bio: string;
  sobre: string;
  /** Formação preenchida além do curso: grau e mês de início. */
  formacao: boolean;
  servicos: string[];
  habilidades: string[];
  trabalhos: { titulo: string; imagem?: string }[];
  experiencias: { cargo: string }[] | null;
  certificados: { nome: string }[] | null;
  idiomas: { idioma: string }[];
  /** Tem WhatsApp ou e-mail de contato. */
  contato: boolean | null;
  links: Record<string, string | undefined> | null;
};

/** Ficha do editor onde cada item se preenche (mesmos ids de PASSOS em app/meu-perfil). */
export type FichaCompletude = "voce" | "graduacao" | "obra" | "contato" | "detalhes" | "experiencia" | "cursos" | "links";

export type ItemCompletude = {
  id: string;
  /** Nome curto do item na lista. */
  rotulo: string;
  /** O que fazer para marcar o item. */
  dica: string;
  ficha: FichaCompletude;
  /** true feito, false falta, null não dá para conferir (dado escondido de quem vê). */
  ok: boolean | null;
};

const tem = (s: string | undefined | null) => !!s && s.trim().length > 0;

export function itensCompletude(d: DadosCompletude): ItemCompletude[] {
  const cursoOuIdioma =
    d.idiomas.some((i) => tem(i.idioma)) || (d.certificados === null ? null : d.certificados.some((c) => tem(c.nome)));
  return [
    { id: "foto", rotulo: "Foto de perfil", dica: "Coloque uma foto de perfil", ficha: "voce", ok: tem(d.foto) },
    { id: "titulo", rotulo: "Título profissional", dica: "Escreva seu título profissional", ficha: "voce", ok: tem(d.titulo) },
    { id: "bio", rotulo: "Resumo", dica: "Escreva um resumo de pelo menos duas frases", ficha: "voce", ok: d.bio.trim().length >= 40 },
    { id: "formacao", rotulo: "Formação", dica: "Complete a formação com grau e início do curso", ficha: "graduacao", ok: d.formacao },
    { id: "obras", rotulo: "2 trabalhos", dica: "Mostre pelo menos 2 trabalhos", ficha: "obra", ok: d.trabalhos.filter((t) => tem(t.titulo)).length >= 2 },
    { id: "imagens", rotulo: "Imagem nos trabalhos", dica: "Coloque imagem nos trabalhos", ficha: "obra", ok: d.trabalhos.some((t) => tem(t.imagem)) },
    { id: "servicos", rotulo: "Serviços", dica: "Escolha os serviços que você oferece", ficha: "contato", ok: d.servicos.length > 0 },
    { id: "contato", rotulo: "Contato", dica: "Coloque um WhatsApp ou e-mail de contato", ficha: "contato", ok: d.contato },
    { id: "sobre", rotulo: "Sobre mim", dica: "Conte mais sobre você em \"Sobre mim\"", ficha: "detalhes", ok: d.sobre.trim().length >= 120 },
    { id: "habilidades", rotulo: "3 habilidades", dica: "Liste pelo menos 3 habilidades", ficha: "detalhes", ok: d.habilidades.filter((h) => tem(h)).length >= 3 },
    { id: "experiencia", rotulo: "Experiência", dica: "Adicione uma experiência (estágio, freela, empresa júnior, extensão)", ficha: "experiencia", ok: d.experiencias === null ? null : d.experiencias.some((e) => tem(e.cargo)) },
    { id: "cursos", rotulo: "Curso ou idioma", dica: "Adicione um curso ou idioma", ficha: "cursos", ok: cursoOuIdioma },
    { id: "links", rotulo: "Link", dica: "Coloque um link (Instagram, Behance, LinkedIn…)", ficha: "links", ok: d.links === null ? null : Object.values(d.links).some((l) => tem(l)) },
  ];
}

/** Resumo para o medidor: quantos itens feitos, porcentagem e se ganhou o selo. */
export function resumoCompletude(itens: ItemCompletude[]) {
  const contados = itens.filter((i) => i.ok !== null);
  const feitos = contados.filter((i) => i.ok).length;
  const total = contados.length;
  return { feitos, total, porcento: total ? Math.round((feitos / total) * 100) : 0, completo: total > 0 && feitos === total };
}

/** Formação além do curso: grau e mês de início (o curso já vem do cadastro). */
export const formacaoPreenchida = (f: { grau?: string; inicio?: string } | undefined) => tem(f?.grau) && tem(f?.inicio);

/** Dados do portfólio como quem vê o perfil enxerga (contatos escondidos não são cobrados). */
export function completudeDoAluno(a: Aluno): DadosCompletude {
  const escondido = !!a.publico || !!a.contatosOcultos;
  // O link público (e a vitrine aberta) também deixa de fora experiências e links.
  return {
    foto: a.foto ?? "",
    titulo: a.titulo ?? "",
    bio: a.bio ?? "",
    sobre: a.sobre ?? "",
    formacao: formacaoPreenchida(a.formacao),
    servicos: a.servicos ?? [],
    habilidades: a.habilidades ?? [],
    trabalhos: a.trabalhos ?? [],
    experiencias: a.publico ? null : (a.experiencias ?? []),
    certificados: escondido ? null : (a.certificados ?? []),
    idiomas: a.idiomas ?? [],
    contato: escondido ? null : tem(a.whatsapp) || tem(a.email),
    links: a.publico ? null : ((a.links ?? {}) as Record<string, string | undefined>),
  };
}

/** O aluno ganhou o selo "Portfólio completo"? */
export function portfolioCompleto(a: Aluno): boolean {
  return resumoCompletude(itensCompletude(completudeDoAluno(a))).completo;
}
