import { celular, el } from "./html.ts";

export type Vista = "filtros" | "legenda" | "ficha";

/**
 * O mesmo painel fica fixo à esquerda no computador e sobe de baixo no celular,
 * onde pode estar fechado, até a metade ou expandido.
 */
export function montarPainel(aoFecharFicha: (focoDentro: boolean) => void) {
  const painel = el("painel");
  const altura = el<HTMLButtonElement>("painel-altura");
  let vista: Vista = "filtros";
  let origem: HTMLElement | null = null;

  function expandir(sim: boolean) {
    painel.classList.toggle("expandido", sim);
    altura.setAttribute("aria-expanded", String(sim));
    altura.setAttribute("aria-label", sim ? "Reduzir painel" : "Expandir painel");
  }
  function mostrar(v: Vista) {
    vista = v;
    painel.dataset.vista = v; // o CSS decide o que aparece em cada tamanho de tela
    painel.classList.add("aberto");
    expandir(false);
    el("painel-conteudo").scrollTop = 0;
  }
  function fechar() {
    const eraFicha = vista === "ficha";
    const focoDentro = painel.contains(document.activeElement);
    mostrar("filtros");
    painel.classList.remove("aberto");
    if (eraFicha) aoFecharFicha(focoDentro);
    else if (celular.matches && focoDentro) origem?.focus();
  }

  altura.addEventListener("click", () => expandir(!painel.classList.contains("expandido")));
  el("painel-fechar").addEventListener("click", fechar);
  for (const v of ["filtros", "legenda"] as const)
    el(`abrir-${v}`).addEventListener("click", () => {
      origem = el(`abrir-${v}`);
      mostrar(v);
      el("painel-fechar").focus({ preventScroll: true });
    });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && (vista === "ficha" || (celular.matches && painel.classList.contains("aberto")))) fechar();
  });

  // Arrastar a alça: para cima expande, para baixo reduz e depois fecha.
  let inicio: number | null = null;
  const puxador = altura.parentElement!;
  puxador.addEventListener("pointerdown", (e) => (inicio = e.clientY));
  addEventListener("pointerup", (e) => {
    if (inicio === null) return;
    const d = e.clientY - inicio;
    inicio = null;
    if (!celular.matches || Math.abs(d) < 30) return;
    if (d < 0) expandir(true);
    else if (painel.classList.contains("expandido")) expandir(false);
    else fechar();
  });

  return {
    mostrar,
    fechar,
    fecharFicha: () => vista === "ficha" && fechar(),
    /** Quanto do mapa o painel cobre. Zero no computador. */
    cobre: () => (celular.matches && painel.classList.contains("aberto") ? painel.offsetHeight - el("barra").offsetHeight : 0),
  };
}
