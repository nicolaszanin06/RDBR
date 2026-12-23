/** Tudo o que muda sem mexer no código: nome, endereço, contato e mapa de fundo. */
export const CONFIG = {
  nome: "Rodovias Duplicadas do Brasil",
  endereco: "https://nicolaszanin06.github.io/RDBR/",
  contato: "nicolaszanin2006@gmail.com",
  myMaps: "https://www.google.com/maps/d/viewer?mid=1km4X8uZHyxJBzoyFHc9vWew859IpPIA",
  /** Estilo do mapa de fundo. Se sair do ar, o site desenha os estados e as rodovias sozinho. */
  estiloFundo: "https://tiles.openfreemap.org/styles/positron",
  /** Quanto esperar pelo fundo antes de seguir sem ele. */
  esperaFundoMs: 5000,
  /** Oeste, sul, leste, norte. */
  brasil: [-74, -33.8, -34.7, 5.3] as [number, number, number, number],
};
