type Valor = string | number | null;

/** CSV do jeito que o Excel em português abre com dois cliques: ponto e vírgula e vírgula decimal. */
export function planilha(cabecalho: string[], linhas: Valor[][]): string {
  const celula = (v: Valor) => {
    const s = typeof v === "number" ? String(v).replace(".", ",") : (v ?? "");
    return /[;"\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  return [cabecalho, ...linhas].map((l) => l.map(celula).join(";")).join("\r\n") + "\r\n";
}
