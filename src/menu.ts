const PRINCIPAIS = [["", "Mapa"], ["viagem.html", "Viagem"], ["rodovias.html", "Rodovias"], ["prazos.html", "Prazos"]] as const;
const MAIS = [
  ["novidades.html", "Novidades"],
  ["dispositivos.html", "Passarelas, trevos e retornos"],
  ["perto-do-gatilho.html", "Tráfego perto do gatilho"],
  ["sobre.html#levar", "Planilha e mapa para o seu site"],
  ["sobre.html", "Sobre o mapa"],
] as const;

/** O mesmo menu em todas as páginas. `atual` é o arquivo da página, vazio no mapa; `acima` leva à raiz do site. */
export function menu(atual: string, acima = "./"): string {
  const link = ([href, nome]: readonly [string, string]) => `<a href="${acima}${href}"${href === atual ? ' aria-current="page"' : ""}>${nome}</a>`;
  // Fecha o "Mais" ao clicar fora ou com Escape.
  return `<nav aria-label="Páginas">${PRINCIPAIS.map(link).join("")}<details id="mais"><summary${MAIS.some(([h]) => h === atual) ? ' class="atual"' : ""}>Mais</summary><div>${MAIS.map(link).join("")}</div></details></nav>
      <script>{const m=document.getElementById("mais");addEventListener("pointerdown",(e)=>{m.contains(e.target)||(m.open=false)});m.addEventListener("keydown",(e)=>{if(e.key==="Escape"&&m.open){e.stopPropagation();m.open=false;m.firstChild.focus()}})}</script>`;
}
