import type { Resultado } from "../dados/busca.ts";
import { km } from "../dados/formato.ts";
import { el, esc } from "./html.ts";

interface Opcoes {
  /** Nulo enquanto os dados não chegaram. */
  buscar: (texto: string) => Resultado[] | null;
  aoFocar: () => void;
  aoEscolher: (r: Resultado) => void;
}

function detalhe(r: Resultado): string {
  if (r.tipo === "rodovia") return `Rodovia, ${km(r.km)}`;
  if (r.tipo === "administracao") return `Administração, ${km(r.km)}`;
  if (r.tipo === "trecho") return `${r.uf}, ${km(r.km)}`;
  return r.tipo === "estado" ? "Estado" : `Cidade, ${r.uf}`;
}

/** Caixa de busca no padrão combobox: setas, Enter e Escape. */
export function montarBusca(o: Opcoes) {
  const campo = el<HTMLInputElement>("busca");
  const lista = el("sugestoes");
  const aviso = el("busca-aviso");
  let itens: Resultado[] = [];
  let ativo = -1;

  function marcar(i: number) {
    ativo = i;
    [...lista.children].forEach((li, n) => {
      li.setAttribute("aria-selected", String(n === i));
      if (n === i) li.scrollIntoView({ block: "nearest" });
    });
    if (i < 0) campo.removeAttribute("aria-activedescendant");
    else campo.setAttribute("aria-activedescendant", `sugestao-${i}`);
  }
  function fechar() {
    lista.hidden = aviso.hidden = true;
    campo.setAttribute("aria-expanded", "false");
    marcar(-1);
  }
  function abrir() {
    if (!campo.value.trim()) return fechar();
    const achados = o.buscar(campo.value);
    itens = achados ?? [];
    lista.innerHTML = itens
      .map((r, i) => `<li role="option" id="sugestao-${i}" data-i="${i}"><b>${esc(r.nome)}</b><span>${esc(detalhe(r))}</span></li>`)
      .join("");
    lista.hidden = !itens.length;
    aviso.hidden = itens.length > 0;
    aviso.textContent = achados ? "Nada encontrado. Tente o número da rodovia, como BR-116." : "Ainda carregando as rodovias…";
    campo.setAttribute("aria-expanded", String(itens.length > 0));
    marcar(-1);
  }
  function escolher(i: number) {
    const r = itens[i];
    if (!r) return;
    campo.value = "";
    fechar();
    campo.blur(); // fecha o teclado do celular
    o.aoEscolher(r);
  }

  campo.addEventListener("input", abrir);
  campo.addEventListener("focus", () => {
    o.aoFocar();
    abrir();
  });
  campo.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault(); // senão o Enter ainda aciona o botão que receber o foco
      escolher(Math.max(0, ativo));
    }
    else if (e.key === "Escape" && campo.value) {
      e.preventDefault();
      e.stopPropagation(); // não fecha a ficha junto
      campo.value = "";
      fechar();
    } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && itens.length && !lista.hidden) {
      e.preventDefault();
      const passo = e.key === "ArrowDown" ? 1 : -1;
      marcar(ativo < 0 && passo < 0 ? itens.length - 1 : (ativo + passo + itens.length) % itens.length);
    }
  });
  // Segura o foco no campo para o clique não fechar a lista antes da hora.
  lista.addEventListener("mousedown", (e) => e.preventDefault());
  lista.addEventListener("click", (e) => {
    const li = (e.target as Element).closest<HTMLElement>("li");
    if (li) escolher(Number(li.dataset.i));
  });
  campo.addEventListener("blur", fechar);

  return { /** Refaz a lista quando chegam mais dados. */ refazer: () => document.activeElement === campo && abrir() };
}
