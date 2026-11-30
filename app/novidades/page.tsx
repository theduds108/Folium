import type { Metadata } from "next";
import { metadadosPagina } from "@/lib/site";
import { ListaNovidades } from "./ListaNovidades";

export const metadata: Metadata = metadadosPagina({
  titulo: "Novidades",
  descricao: "O que mudou no Fólium: melhorias e novos recursos da plataforma, em linguagem simples.",
  caminho: "/novidades/",
});

export default function Novidades() {
  return (
    <div className="container pagina nv">
      <header className="nv-topo">
        <div className="rotulos">
          <span>Novidades</span>
          <span>O que mudou no Fólium</span>
        </div>
        <h1>Sempre que o Fólium melhora, você fica sabendo.</h1>
        <p className="nv-lead">Aqui ficam as atualizações do app, da mais recente para a mais antiga.</p>
      </header>
      <ListaNovidades />
    </div>
  );
}
