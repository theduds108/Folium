"use client";

/**
 * Baixa o portfólio em PDF pela janela de impressão do navegador ("Salvar como PDF").
 * Antes de abrir a janela: carrega todas as imagens (as de baixo da página carregam só ao rolar),
 * volta os carrosséis para a capa e troca o título da página, que vira o nome do arquivo.
 * O visual do PDF está em globals.css (@media print).
 */
export function BotaoPdf({ rotulo = "Baixar em PDF", nome }: { rotulo?: string; /** Nome da pessoa, usado no nome do arquivo. */ nome?: string }) {
  const baixar = async () => {
    document.querySelectorAll<HTMLElement>(".galeria-trilho").forEach((t) => (t.scrollLeft = 0));
    const imagens = Array.from(document.querySelectorAll<HTMLImageElement>(".perfil img"));
    imagens.forEach((img) => (img.loading = "eager"));
    await Promise.race([
      Promise.all(imagens.map((img) => (img.complete ? Promise.resolve() : img.decode().catch(() => {})))),
      new Promise((ok) => setTimeout(ok, 4000)),
    ]);
    const titulo = document.title;
    if (nome) document.title = `Portfólio ${nome} - Fólium`;
    const voltar = () => {
      document.title = titulo;
      window.removeEventListener("afterprint", voltar);
    };
    window.addEventListener("afterprint", voltar);
    window.print();
  };
  return (
    <button type="button" className="botao botao-contorno botao-pdf" onClick={baixar}>
      {rotulo}
    </button>
  );
}
