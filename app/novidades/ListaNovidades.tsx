"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { useNovidades } from "@/lib/novidades-vistas";

function dataLonga(iso: string) {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(a, m - 1, d).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });
}

export function ListaNovidades() {
  const { lista, idsNovos, carregado, marcarTodasVistas } = useNovidades();
  // Guarda quais eram novas ao abrir, para destacar nesta visita mesmo depois de marcar como vistas.
  const destacar = useRef<string[] | null>(null);
  if (carregado && destacar.current === null) destacar.current = idsNovos;

  useEffect(() => {
    if (carregado) marcarTodasVistas();
  }, [carregado, marcarTodasVistas]);

  return (
    <ol className="nv-lista">
      {lista.map((n) => {
        const novo = destacar.current?.includes(n.id);
        return (
          <li key={n.id} className={`nv-item cartao${novo ? " nv-novo" : ""}`}>
            <div className="nv-meta">
              <time dateTime={n.data}>{dataLonga(n.data)}</time>
              {novo && <span className="nv-selo">Novo</span>}
            </div>
            <h2>{n.titulo}</h2>
            <p>{n.texto}</p>
            {n.link && (
              <Link href={n.link.href} className="link-texto">
                {n.link.rotulo}
              </Link>
            )}
          </li>
        );
      })}
    </ol>
  );
}
