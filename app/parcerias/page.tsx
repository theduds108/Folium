import type { Metadata } from "next";
import Link from "next/link";
import { metadadosPagina } from "@/lib/site";
import { EQUIPE } from "@/lib/conteudo";
import { FORNECEDOR } from "@/lib/fornecedor";
import { Anotacao, Ornamentos } from "@/components/Zine";
import { NumerosAoVivo } from "./NumerosAoVivo";
import { EmpresasParceiras } from "@/components/EmpresasParceiras";

export const metadata: Metadata = metadadosPagina({
  titulo: "Parcerias",
  descricao: "Para faculdades e instituições da região: o que a sua instituição ganha sendo parceira do Fólium e como funciona.",
  caminho: "/parcerias/",
});

/** O que a instituição ganha. É o resumo de uma tela, logo na abertura. */
const GANHOS = [
  {
    titulo: "Visibilidade dos alunos",
    texto: "Cada aluno ganha um portfólio público com o nome da instituição e o selo de vínculo conferido pelo e-mail institucional.",
  },
  {
    titulo: "Empregabilidade",
    texto: "Freelas, projetos e estágios da região chegam direto aos alunos, só de contratantes aprovados pela equipe.",
  },
  {
    titulo: "Dados de uso agregados",
    texto: "Relatório por semestre com adesão, visitas e vagas, só em totais, sem nenhum dado pessoal de aluno.",
  },
];

/** Pesquisa de campo de novembro de 2026 (21 universitários e 4 contratantes). */
const PESQUISA = [
  { numero: "15 de 21", texto: "universitários não mostram o que já fizeram em lugar nenhum" },
  { numero: "9 de 21", texto: "têm trabalhos prontos, mas não sabem como apresentar" },
  { numero: "9 de 21", texto: "apontam a falta de experiência como a maior barreira" },
  { numero: "12 de 21", texto: "estudam em outra cidade e conhecem pouco o mercado de Bauru" },
];

const PASSOS = [
  {
    titulo: "A instituição apresenta",
    texto: "Divulga o Fólium aos alunos pelos canais oficiais: e-mail, coordenações de curso e ambiente virtual.",
  },
  {
    titulo: "O aluno monta a vitrine",
    texto: "Entra com o e-mail da faculdade, publica os trabalhos com ficha técnica e fica visível para quem contrata.",
  },
  {
    titulo: "A região contrata com segurança",
    texto: "Contratantes passam por aprovação, seguem o código de conduta e registram cada combinado na plataforma.",
  },
  {
    titulo: "A instituição acompanha",
    texto: "Recebe os números do semestre para usar em relatórios de empregabilidade e avaliação institucional.",
  },
];

const RELATORIO_TEM = [
  "Cadastros de alunos e de contratantes por semana",
  "Portfólios publicados e trabalhos na vitrine",
  "Visitas reais aos portfólios",
  "Vagas, freelas e projetos aprovados",
  "Cursos com mais portfólios e mais procura",
];

const RELATORIO_NAO_TEM = [
  "Nome, e-mail, telefone ou foto de aluno",
  "Quem visitou qual portfólio",
  "Valores combinados entre aluno e contratante",
  "Qualquer dado que identifique uma pessoa",
];

/**
 * Página pública de parceria para instituições (faculdades, institutos e entidades da região).
 * Ordem: resumo de uma tela (o que ganha) → números reais → como funciona → dados sem dado pessoal → pedido → contato.
 * Números: a pesquisa de campo é fixa; os da plataforma vêm do banco, só em totais (NumerosAoVivo).
 */
export default function Parcerias() {
  return (
    <div className="container pagina sb pc">
      <header className="pc-abertura">
        <div className="rotulos">
          <span>Para instituições</span>
          <span>Bauru · SP · 2026</span>
        </div>
        <h1 className="sb-titulo pc-titulo">Seus alunos, vistos por quem contrata.</h1>
        <Anotacao className="pc-anotacao">com o nome da sua instituição junto</Anotacao>
        <p className="sb-lead">
          O Fólium é a vitrine de portfólios dos universitários da região. A instituição parceira dá aos alunos um lugar
          seguro para mostrar o que sabem fazer e acompanha, em números, o que isso gera de oportunidade.
        </p>
        <ol className="pc-ganhos">
          {GANHOS.map((g, i) => (
            <li key={g.titulo}>
              <span className="sb-dif-num pc-ganho-num" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
              <h2>{g.titulo}</h2>
              <p>{g.texto}</p>
            </li>
          ))}
        </ol>
        <div className="sb-acoes">
          <a href="#pedido" className="botao botao-primario">Ver o pedido de parceria</a>
          <Link href="/talentos" className="botao botao-contorno">Ver a vitrine</Link>
        </div>
      </header>

      <section className="sb-bloco" aria-labelledby="pc-numeros">
        <p className="sb-sobretitulo">Números reais</p>
        <h2 className="sb-h2" id="pc-numeros">O problema existe, e o Fólium já está no ar.</h2>
        <div className="pc-dados">
          <div>
            <p className="sb-quem">Pesquisa de campo, novembro de 2026</p>
            <ul className="pc-pesquisa">
              {PESQUISA.map((p) => (
                <li key={p.texto}>
                  <strong>{p.numero}</strong>
                  <span>{p.texto}</span>
                </li>
              ))}
            </ul>
            <p className="pc-nota">
              Questionário com 21 universitários e 4 contratantes da região. Entre os contratantes, os canais de hoje são
              indicação, redes sociais e CIEE.
            </p>
          </div>
          <NumerosAoVivo />
        </div>
      </section>

      <EmpresasParceiras variante="parcerias" />

      <section className="sb-bloco" aria-labelledby="pc-como">
        <p className="sb-sobretitulo">Como funciona</p>
        <h2 className="sb-h2" id="pc-como">Quatro passos, sem trabalho extra para a instituição.</h2>
        <ol className="sb-passos pc-passos">
          {PASSOS.map((p, i) => (
            <li key={p.titulo}>
              <span className="sb-passo-num" aria-hidden="true">{i + 1}</span>
              <h3>{p.titulo}</h3>
              <p>{p.texto}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="sb-bloco" aria-labelledby="pc-dados-titulo">
        <p className="sb-sobretitulo">Dados e LGPD</p>
        <h2 className="sb-h2" id="pc-dados-titulo">A instituição vê o todo. Nunca a pessoa.</h2>
        <div className="sb-lados">
          <article>
            <p className="sb-quem">O relatório traz</p>
            <ul className="pc-lista pc-lista-sim">
              {RELATORIO_TEM.map((t) => <li key={t}>{t}</li>)}
            </ul>
          </article>
          <article>
            <p className="sb-quem">O relatório nunca traz</p>
            <ul className="pc-lista pc-lista-nao">
              {RELATORIO_NAO_TEM.map((t) => <li key={t}>{t}</li>)}
            </ul>
          </article>
        </div>
        <p className="pc-nota pc-nota-larga">
          O aluno decide o que publica, pode baixar os próprios dados e excluir a conta quando quiser. Contato de aluno
          só aparece para quem entrou com conta. Detalhes em <Link href="/privacidade">Privacidade</Link> e{" "}
          <Link href="/conduta">Conduta e segurança</Link>.
        </p>
      </section>

      <section className="sb-bloco pc-pedido" id="pedido" aria-labelledby="pc-pedido">
        <p className="sb-sobretitulo">O pedido</p>
        <h2 className="sb-h2" id="pc-pedido">O que pedimos à instituição parceira.</h2>
        <ol className="pc-pedidos">
          <li>
            <strong>Apresentar o Fólium aos alunos</strong>
            <span>Um comunicado pelos canais oficiais e o apoio das coordenações de curso no início do semestre.</span>
          </li>
          <li>
            <strong>Validar o vínculo dos alunos</strong>
            <span>Confirmar o domínio de e-mail institucional, para que o selo de aluno verificado tenha o aval da instituição.</span>
          </li>
          <li>
            <strong>Indicar uma pessoa de contato</strong>
            <span>Alguém da instituição para receber o relatório do semestre e conversar sobre ajustes.</span>
          </li>
          <li>
            <strong>Aproximar as empresas da região</strong>
            <span>Para institutos e entidades: levar o Fólium às empresas e empregadores com quem já se relacionam.</span>
          </li>
        </ol>
        <p className="pc-proposta">
          <span className="pc-carimbo">Proposta</span>
          Piloto no 1º semestre de 2027, sem custo para a instituição, com relatório de resultados ao fim do semestre.
        </p>
      </section>

      <section className="sb-fecho pc-contato" aria-labelledby="pc-contato">
        <Ornamentos claro />
        <h2 id="pc-contato">Vamos conversar?</h2>
        <p className="sb-fecho-sub">
          Fale com a equipe do Fólium. Projeto da disciplina de Empreendedorismo, Ciência da Computação e Jornalismo,
          UNISAGRADO.
        </p>
        <ul className="sb-equipe">
          {EQUIPE.map((nome) => (
            <li key={nome}>{nome}</li>
          ))}
        </ul>
        <div className="sb-acoes sb-acoes-centro">
          {FORNECEDOR.email ? (
            <a href={`mailto:${FORNECEDOR.email}?subject=${encodeURIComponent("Parceria com o Fólium")}`} className="botao botao-claro">
              Escrever para {FORNECEDOR.email}
            </a>
          ) : (
            <Link href="/sobre" className="botao botao-claro">Conhecer a equipe</Link>
          )}
          <Link href="/talentos" className="botao botao-contorno-claro">Ver a vitrine</Link>
        </div>
      </section>
    </div>
  );
}
