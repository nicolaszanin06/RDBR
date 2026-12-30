#!/usr/bin/env python3
"""Lê nos PERs os dispositivos previstos (passarelas, trevos, retornos, rotatórias) e grava public/dados/dispositivos.json.

Uso:  python3 scripts/dispositivos.py "../PERS"
Roda à mão, só quando chega contrato novo. O site não depende dele para ser montado.
Precisa do PyMuPDF (pip install pymupdf), que lê as tabelas do PDF célula por célula.

Das tabelas do PDF só entra a linha que traz latitude e longitude. O que o programa não lê sozinho (contrato escaneado
ou que só dá o quilômetro) está copiado à mão em dados/dispositivos-transcritos.txt; ali, o que não tem coordenada
recebe a posição de dados/posicoes-do-km.json e sai marcado com "aproximado".
"""
import collections, concurrent.futures, json, re, sys
from pathlib import Path

from converter import carrega_ufs, uf_do_ponto

RAIZ = Path(__file__).resolve().parent.parent
TRANSCRITOS = RAIZ / "dados/dispositivos-transcritos.txt"
POSICOES = RAIZ / "dados/posicoes-do-km.json"
# Nome do arquivo na pasta dos PERs -> administração, igual ao My Maps, e a versão lida.
CONTRATOS = {
    "EPR Iguacu": "EPR Iguaçu", "EPR Litoral Pioneiro atualizado": "EPR Litoral Pioneiro", "EPR Parana Atualizado": "EPR Paraná",
    "EPR Via mineira": "EPR Via Mineira", "Ecovias Rio Minas": "Ecovias Rio Minas", "Elovias": "Elovias", "Motiva Parana": "Motiva Paraná",
    "NOVA-364": "Nova 364", "NOVA-381": "Nova 381", "RioSP": "Motiva RioSP", "Rota Verde Goias": "Rota Verde", "Via Araucaria": "Via Araucária",
    "Via Campo": "Via Campo", "Way-153": "Way-153", "Way-262": "Way-262", "Way-364": "Way-364", "csg-per": "CSG",
    "ecovias capixaba": "Ecovias Capixaba", "ecovias gerais": "Ecovias das Gerais", "motiva pantanal": "Motiva Pantanal", "per-atualizado": "Motiva Costeira & Litoral Sul",
    "EPR Regis": "EPR Régis", "Rota 2 de Julho": "Rota 2 de Julho",
}
COORD = re.compile(r"(\d{1,2})\s*[°ºo]\s*(\d{1,2})\s*['’´′‘]\s*(\d{1,2}(?:[.,]\s?\d+)?)?")
# (o que procurar, grupo, nome mostrado); a ordem importa
TIPOS = [(re.compile(p, re.I), g, n) for p, g, n in [
    (r"passarela", "passarela", "Passarela"),
    (r"retornos? em desn[íi]vel", "retorno", "Retorno em desnível"),
    (r"trombeta", "trevo", "Trevo tipo trombeta"),
    (r"diamante", "trevo", "Trevo tipo diamante"),
    (r"parclo|trevo parcial", "trevo", "Trevo parcial"),
    (r"trevo completo", "trevo", "Trevo completo"),
    (r"(retorno|interse).*tipo x ou tipo u", "retorno", "Retorno em nível"),
    (r"(retorno|interse[çc]).*(\bem|tipo) [\"“”]?x\b", "retorno", "Retorno em X"),
    (r"(retorno|interse[çc]).*(\bem|tipo) [\"“”]?u\b|retorno u\b", "retorno", "Retorno em U"),
    (r"rotat[óo]rias?.*alongad|r[óo]tulas?.*alongad", "rotatoria", "Rotatória alongada"),
    (r"rotat[óo]ria|r[óo]tula", "rotatoria", "Rotatória"),
    (r"retorno", "retorno", "Retorno em nível"),
    (r"passage[mn]s? inferior", "trevo", "Passagem inferior"),
    (r"passage[mn]s? superior", "trevo", "Passagem superior"),
    (r"passagem em desn[íi]vel|dispositivos? em desn[íi]vel", "trevo", "Passagem em desnível"),
    (r"\btrevo", "trevo", "Trevo"),
    (r"tipo gota", "trevo", "Trevo em nível tipo gota"),
    (r"melhorias? de interse", "trevo", "Trevo ou acesso"),
]]
FORA = re.compile(r"\bprojeto de|adequação de dispositivos|ônibus|acesso|faixa|traçado|curva|fauna|pedágio|pesag|descanso|\bbases?\b|BSO|UOP|\bOAE|obras? de arte|duplica|marginais|homogên|velocid|iluminação|barreira|canaliza|greide|agulha|escritório|\bpostos?\b|edifica|demoli|transpasse|alça", re.I)
ANO = re.compile(r"(\d{1,2})\s*[º°oª]?\s*(?:(?:e|a|ao)\s*(\d{1,2})\s*[º°oª]?)?\s*(?:ano)?\.?\*?", re.I)
KM = re.compile(r"\d{1,3}[,.+]\d{1,3}|[1-9]\d\d")
RODOVIA = re.compile(r"\b(BR|PRC?|SP|RJ|MG|ERS|RSC|BRS|RS|SC|MS|GO)\s?-?\s?(\d{3})\b")
SRE = re.compile(r"\b(\d{3})(ERS|RSC|BRS)\d{4}\b")  # código do trecho usado no Rio Grande do Sul
# Concessões de uma rodovia só, em que a tabela não repete o nome dela.
UNICA = {"Motiva Costeira & Litoral Sul": "BR-101", "Elovias": "BR-040", "Motiva Pantanal": "BR-163", "Nova 364": "BR-364"}


def pontos(celulas):
    return [-(float(g) + float(m) / 60 + float((s or "0").replace(",", ".").replace(" ", "")) / 3600) for g, m, s in COORD.findall(" | ".join(celulas))]


def tipo(texto):
    return next(((g, n) for r, g, n in TIPOS if r.search(texto)), None)


def palavras(celulas):
    return set(" ".join(celulas or []).lower().split())


def tabelas(pdf):
    import pymupdf
    pymupdf.TOOLS.mupdf_display_errors(False)
    sobra = ""  # título no pé de uma página, com a tabela na seguinte
    for i, pagina in enumerate(pymupdf.open(pdf), 1):
        texto = pagina.get_text()
        if len(COORD.findall(texto)) < 2 or texto.count(".....") > 5:
            sobra = "" if texto.count(".....") > 5 else " ".join(texto.split())[-400:]
            continue
        escrito = [(l["bbox"], "".join(s["text"] for s in l["spans"])) for b in pagina.get_text("dict")["blocks"] for l in b.get("lines", [])]
        base = 0
        for t in sorted(pagina.find_tables().tables, key=lambda t: t.bbox[1]):
            topo = t.bbox[1]
            # Título é o que está entre a tabela de cima e esta.
            acima = sorted((x for x in escrito if base - 2 <= x[0][1] and x[0][3] <= topo + 4 and x[0][3] > topo - 90), key=lambda x: (round(x[0][1]), x[0][0]))
            titulo = " ".join(" ".join([sobra, *(x[1] for x in acima)]).split())
            base, sobra = t.bbox[3], ""
            yield i, titulo, [[" ".join((c or "").split()) for c in l] for l in t.extract()]
        sobra = " ".join(" ".join(x[1] for x in escrito if x[0][1] >= base).split())[-400:]


def ler(pdf, conc):
    ultimo, cabecalho, pag_ant, da_tabela = None, None, 0, None
    for pag, titulo, linhas in tabelas(pdf):
        cab = [c for l in linhas[:4] if not pontos(l) for c in l if c]
        ts = re.findall(r"(?:Tabela|Quadro)\s+\d+.*", " ".join([titulo, *(c for c in cab if len(c) > 20)]))
        nome = re.split(r"(?=(?:Tabela|Quadro)\s+\d+)", ts[-1])[-1] if ts else " ".join([titulo[-230:], *(c for c in cab if len(c) > 20)])
        novo = tipo(nome)
        if FORA.search(nome) and not (novo and novo[0] == "passarela") or re.search("demoli", nome, re.I):
            ultimo = None if titulo or cab else ultimo
            continue
        # Tabela que continua na outra página vem sem título, mas com o mesmo cabeçalho.
        if not novo and not (ultimo and pag - pag_ant <= 1 and (cab == cabecalho or not cab or not ts and palavras(cab) <= palavras(cabecalho))):
            ultimo = None
            continue
        ultimo, cabecalho, pag_ant = novo or ultimo, cab or cabecalho, pag
        da_tabela = RODOVIA.search(nome) or (None if novo else da_tabela)
        for l in linhas:
            p = pontos(l)
            if len(p) != 2 or not (-34 < p[0] < 6 and -74 < p[1] < -34) or abs(p[0] - p[1]) < 0.01:
                continue
            cel = [c for c in l if c]
            acao = next((c for c in cel if re.match(r"(?i)(demoli|melhori|adequa|remodel|reform)", c)), "")
            if re.match("(?i)demoli", acao):
                continue
            proprio = next((x for x in (tipo(c) for c in cel if len(c) < 60 and not COORD.search(c)) if x), None)
            grupo, rotulo = proprio if proprio and (proprio[0] == ultimo[0] or proprio[1] != "Rotatória") else ultimo
            sem_coord = [c for c in cel if not COORD.search(c)]
            anos = [m for m in (ANO.fullmatch(c) for c in sem_coord[1:]) if m]
            km = [c.strip("* ") for c in sem_coord if KM.fullmatch(c.strip("* "))]
            sre = next((m for m in map(SRE.search, sem_coord) if m), None)
            r = next((m for m in map(RODOVIA.search, sem_coord) if m), None) or da_tabela
            rodovia = f"{sre[2]}-{sre[1]}" if sre else f"{r[1]}-{r[2]}" if r else UNICA.get(conc)
            yield {
                "grupo": grupo, "tipo": rotulo, "melhoria": bool(acao), "administracao": conc,
                "rodovia": rodovia and re.sub("^BRS", "BR", rodovia),
                "km": float(km[-1 if conc == "CSG" else 0].replace(",", ".").replace("+", ".")) if km else None,
                "ano": max(int(x) for x in anos[-1].groups() if x) if anos else None,
                "pagina": pag, "lon": round(p[1], 5), "lat": round(p[0], 5),
            }


def transcritos():
    """Linhas de dados/dispositivos-transcritos.txt. Sem coordenada no contrato, lon e lat vêm vazios."""
    grupos = {**{n: g for _, g, n in TIPOS}, "Trevo direcional": "trevo", "Trevo tipo ferradura": "trevo", "Trevo especial": "trevo",
              "Entroncamento tipo T": "trevo", "Entroncamento tipo X": "trevo"}
    for n, linha in enumerate(TRANSCRITOS.read_text("utf-8").splitlines(), 1):
        if not linha.strip() or linha.startswith("#"):
            continue
        if linha.startswith("@"):
            adm, pagina, nome, estrada = (c.strip() for c in linha[1:].split("|"))
            rodovia, uf = estrada.split("/")
            continue
        m = re.fullmatch(r"(\d+,\d+)(?: (\S+°\S+) (\S+°\S+))? (\d+)( m)?", linha)
        p = pontos([m[2], m[3]]) if m and m[2] else [None, None]
        if not m or len(p) != 2:
            raise SystemExit(f"{TRANSCRITOS.name}, linha {n}: não entendi {linha!r}")
        yield {
            "grupo": grupos[nome], "tipo": nome, "melhoria": bool(m[5]), "administracao": adm, "rodovia": rodovia,
            "km": float(m[1].replace(",", ".")), "ano": int(m[4]), "pagina": int(pagina),
            "lon": p[1] and round(p[1], 5), "lat": p[0] and round(p[0], 5), "uf": uf,
        }


def chave_km(d):
    return f"{d['rodovia']}/{d['uf']} {d['km']}"


def ler_pdf(pdf):
    return list(ler(pdf, CONTRATOS[pdf.stem]))


def main():
    pasta = Path(sys.argv[1])
    saida, vistos, ufs = [], set(), carrega_ufs()
    todos = sorted(pasta.rglob("*.pdf"))
    print("fora da lista:", ", ".join(p.stem for p in todos if p.stem not in CONTRATOS))
    pdfs = [p for p in todos if p.stem in CONTRATOS]
    with concurrent.futures.ProcessPoolExecutor(5) as processos:
        lidos = list(processos.map(ler_pdf, pdfs))
    for pdf, lista in zip(pdfs, lidos):
        achados = []
        for d in lista:
            chave = (d["administracao"], d["tipo"], d["lon"], d["lat"])
            if chave not in vistos:
                vistos.add(chave)
                d["uf"] = uf_do_ponto((d["lon"], d["lat"]), ufs)
                achados.append(d)
        print(f"{len(achados):4}  {pdf.stem}  {dict(collections.Counter(d['grupo'] for d in achados))}  sem ano: {sum(d['ano'] is None for d in achados)}")
        saida += achados
    pelo_km, copiados = json.loads(POSICOES.read_text("utf-8")), collections.Counter()
    for d in transcritos():
        if d["lon"] is None:
            if chave_km(d) not in pelo_km:
                print("AVISO: sem posição, rode scripts/posicao_do_km.py:", d["administracao"], chave_km(d))
                continue
            d["lon"], d["lat"] = pelo_km[chave_km(d)]
            d["aproximado"] = True
        copiados[d["administracao"]] += 1
        saida.append(d)
    print("copiados à mão:", dict(copiados))
    destino = RAIZ / "public/dados/dispositivos.json"
    destino.write_text("[\n" + ",\n".join(json.dumps(d, ensure_ascii=False, separators=(",", ":")) for d in saida) + "\n]\n", "utf-8", newline="\n")
    print(len(saida), "dispositivos")


if __name__ == "__main__":
    main()
