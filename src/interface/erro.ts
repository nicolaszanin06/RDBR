import { CONFIG } from "../config.ts";

/** Abre o e-mail da pessoa já com o trecho identificado. Nada é enviado pelo site. */
export function linkDeErro(titulo: string, detalhe: string, busca: string): string {
  const corpo = `Trecho: ${titulo}\n${detalhe}\n${CONFIG.endereco}${busca}\n\nO que está errado:\n\nOnde vi a informação certa (link ou documento, se tiver):\n`;
  return `mailto:${CONFIG.contato}?subject=${encodeURIComponent(`Erro no mapa: ${titulo}`)}&body=${encodeURIComponent(corpo.replaceAll("\n", "\r\n"))}`;
}
