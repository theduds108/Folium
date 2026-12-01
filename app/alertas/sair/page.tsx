"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { pararDeReceberAlertas } from "@/lib/alertas";

/**
 * Link "Parar de receber" dos e-mails de alerta. Funciona sem login, só com o código do link.
 * Pede um toque de confirmação (e não desliga ao abrir) porque alguns programas de e-mail abrem
 * os links sozinhos para conferir se são seguros.
 */
export default function PararDeReceber() {
  const [token, setToken] = useState<string | null>(null);
  const [estado, setEstado] = useState<"" | "enviando" | "feito" | "invalido" | "erro">("");

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("t") ?? "";
    // Código que nem tem cara de código: já mostra "link inválido", sem botão.
    setToken(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(t) ? t : "");
  }, []);

  if (token === null) return null;

  async function parar() {
    setEstado("enviando");
    const r = await pararDeReceberAlertas(token ?? "");
    setEstado(r === "desligado" ? "feito" : r);
  }

  return (
    <div className="container">
      <div className="cartao pagina-estreita">
        <h1 style={{ fontSize: "var(--t-tit-m)" }}>Parar de receber alertas</h1>
        {estado === "feito" ? (
          <>
            <p role="status">Pronto: você não vai mais receber alertas por e-mail do Fólium.</p>
            <p className="suave">Mudou de ideia? Entre na sua conta e ligue de novo em Alertas por e-mail.</p>
            <Link href="/alertas" className="botao botao-contorno" style={{ width: "100%" }}>Escolher meus alertas</Link>
          </>
        ) : !token || estado === "invalido" ? (
          <>
            <p role="alert">Este link não vale mais ou já foi usado.</p>
            <p className="suave">Entre na sua conta para desligar ou mudar os alertas.</p>
            <Link href="/alertas" className="botao botao-primario" style={{ width: "100%" }}>Ir para meus alertas</Link>
          </>
        ) : (
          <>
            <p className="suave">Toque no botão para desligar os alertas por e-mail desta conta. Não precisa entrar.</p>
            {estado === "erro" && <p className="erro" role="alert">Não consegui desligar agora. Tente de novo em instantes.</p>}
            <button type="button" className="botao botao-primario" style={{ width: "100%" }} onClick={parar} disabled={estado === "enviando"}>
              {estado === "enviando" ? "Desligando…" : "Parar de receber"}
            </button>
            <Link href="/" className="link-texto" style={{ display: "block", marginTop: 12 }}>Voltar ao início</Link>
          </>
        )}
      </div>
    </div>
  );
}
