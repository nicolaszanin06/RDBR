"""Baixa o KMZ do My Maps e troca dados/mapa.kmz quando o mapa mudou.

Uso: python3 scripts/buscar_mapa.py [--forcar]
Sai com código 1, sem trocar o arquivo, se o download falhar ou se o mapa novo
parecer incompleto. Com --forcar, aceita um mapa bem menor que o atual.
"""
import io
import re
import sys
import time
import urllib.request
import zipfile
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
URL = "https://www.google.com/maps/d/kml?mid=1km4X8uZHyxJBzoyFHc9vWew859IpPIA"
QUEDA_MAXIMA = 0.05  # uma camada apagada por engano não pode ir para o ar sozinha
TENTATIVAS, ESPERA = 4, 30  # segundos entre uma e outra


def linhas_por_camada(kml):
    return {re.search(r"<name>(.*?)</name>", p, re.S)[1].strip(): p.count("<LineString>")
            for p in re.findall(r"<Folder>.*?</Folder>", kml, re.S)}


def problema(antes, depois):
    """Diz por que o mapa novo parece incompleto, ou None se está tudo bem."""
    a, d = linhas_por_camada(antes), linhas_por_camada(depois)
    vazias = [c for c, n in a.items() if n and not d.get(c)]
    if vazias:
        return f"camada sumiu, ficou vazia ou mudou de nome: {', '.join(vazias)}"
    if sum(d.values()) < sum(a.values()) * (1 - QUEDA_MAXIMA):
        return f"o mapa caiu de {sum(a.values())} para {sum(d.values())} linhas"
    return None


def baixa():
    """Devolve o arquivo e o KML de dentro dele, ou (None, None) se não veio um KMZ."""
    try:
        with urllib.request.urlopen(URL, timeout=60) as r:
            bruto = r.read()
        return bruto, zipfile.ZipFile(io.BytesIO(bruto)).read("doc.kml").decode("utf-8")
    except (OSError, zipfile.BadZipFile, KeyError):
        return None, None


def main():
    destino = RAIZ / "dados/mapa.kmz"
    atual = zipfile.ZipFile(destino).read("doc.kml").decode("utf-8")
    # O My Maps às vezes responde por alguns instantes com um mapa vazio.
    for tentativa in range(TENTATIVAS):
        if tentativa:
            time.sleep(ESPERA)
        bruto, novo = baixa()
        motivo = problema(atual, novo) if novo else "o My Maps não devolveu um KMZ. Confira se o mapa continua público"
        if not motivo:
            break
        print(f"Tentativa {tentativa + 1}: {motivo}.", flush=True)
    if not novo:
        sys.exit(f"ERRO {motivo}.")
    if novo == atual:
        print("O mapa não mudou.")
        return
    if motivo and "--forcar" not in sys.argv:
        sys.exit(f"ERRO {motivo}. Se foi de propósito, rode de novo com a opção forçar.")
    destino.write_bytes(bruto)
    print(f"Mapa novo: {sum(linhas_por_camada(novo).values())} linhas.")


if __name__ == "__main__":
    main()
