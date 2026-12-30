#!/usr/bin/env python3
"""Converte o KMZ exportado do My Maps nos dados do site.

Uso:  python3 scripts/converter.py [dados/mapa.kmz]
Gera: public/dados/trechos.geojson, resumo.json, links.json e trafego.json; atualiza dados/links-antigos.json e dados/novidades.json
Só usa a biblioteca padrão. Sai com código 1 se houver ERRO; AVISO não bloqueia.
"""
import collections, datetime, hashlib, json, math, re, sys, unicodedata, zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

import links
import novidades
import trafego

RAIZ = Path(__file__).resolve().parent.parent
NS = "{http://www.opengis.net/kml/2.2}"
MESES = dict(zip("jan fev mar abr mai jun jul ago set out nov dez".split(), range(1, 13)))
CATEGORIAS = [  # (id, trecho que identifica o nome da camada, sem acento e minúsculo)
    ("gatilho", "gatilho"), ("projetada", "projetada"), ("prevista", "prevista"),
    ("em_obras", "em duplicacao"), ("duplicada", "duplicadas"),
]
IGNORAR = ("pendencia",)


def sem_acento(s):
    return "".join(c for c in unicodedata.normalize("NFD", s) if not unicodedata.combining(c)).lower()


def categoria(camada):
    s = sem_acento(camada)
    if any(i in s for i in IGNORAR):
        return None
    for cid, chave in CATEGORIAS:
        if chave in s:
            return cid
    raise SystemExit(f"ERRO: camada desconhecida no KMZ: {camada!r}")


def dist(a, b):
    p1, p2 = math.radians(a[1]), math.radians(b[1])
    h = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(b[0] - a[0]) / 2) ** 2
    return 2 * 6371.0088 * math.asin(math.sqrt(h))


def carrega_ufs():
    ufs = []
    for f in json.loads((RAIZ / "dados/uf.geojson").read_text("utf-8"))["features"]:
        g = f["geometry"]
        pols = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
        for p in pols:
            xs, ys = [q[0] for q in p[0]], [q[1] for q in p[0]]
            ufs.append((f["properties"]["uf"], p, (min(xs), min(ys), max(xs), max(ys))))
    return ufs


def dentro(p, anel):
    x, y, d = p[0], p[1], False
    for (x1, y1), (x2, y2) in zip(anel, anel[1:]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            d = not d
    return d


def uf_do_ponto(p, ufs):
    for uf, aneis, (a, b, c, e) in ufs:
        if a <= p[0] <= c and b <= p[1] <= e and dentro(p, aneis[0]) and not any(dentro(p, h) for h in aneis[1:]):
            return uf
    return None


def km_por_uf(linha, ufs):
    """Amostra a linha a cada ~1 km e soma a extensão em cada estado."""
    d = collections.Counter()
    for a, b in zip(linha, linha[1:]):
        km = dist(a, b)
        n = max(1, math.ceil(km))
        for i in range(n):
            t = (i + 0.5) / n
            d[uf_do_ponto((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t), ufs)] += km / n
    fora, total = d.pop(None, 0), sum(d.values())
    if not total:
        return {}, fora
    r = {u: v * (total + fora) / total for u, v in d.items()}
    # some lasca de menos de 1% e 1 km, que é só imprecisão da divisa
    ok = {u: v for u, v in r.items() if v >= 1 or v / (total + fora) >= 0.05}
    k = (total + fora) / sum(ok.values())
    return {u: round(v * k, 1) for u, v in sorted(ok.items(), key=lambda t: -t[1])}, fora


def rodovias(nome):
    """'SP-330/BR-050' -> [SP-330, BR-050]; 'BR-163/364' -> [BR-163, BR-364]; contorno -> []"""
    out, pref = [], None
    for m in re.finditer(r"\b(?:([A-Z]{2,3})-?)?(\d{2,3})\b", nome):
        pref = m[1] or pref
        if pref:
            out.append(f"{pref}-{m[2]}")
    return out


def prazo(nome):
    """Devolve (tipo, 'AAAA-MM' | None, ano de concessão | None, situação | None)."""
    sit = "adiamento_em_analise" if "adiamento em análise" in nome else "antecipacao_autorizada" if "antecipação autorizada" in nome else "data_proposta" if "data proposta" in nome else None
    m = re.search(r" - até (\w{3})/(\d{4})", nome)
    if m:
        return "data", f"{m[2]}-{MESES[m[1]]:02d}", None, sit
    m = re.search(r" - até o (\d+)º ano de concessão", nome)
    if m:
        return "ano_concessao", None, int(m[1]), sit
    if "sem prazo no PER" in nome:
        return "sem_prazo_no_per", None, None, sit
    if "prazo a definir" in nome:
        return "a_definir", None, None, sit
    return None, None, None, sit


def descricao(d):
    """Separa a descrição padronizada em fonte, início, segmento e notas livres."""
    r = {"fonte": None, "inicio_concessao": None, "segmento_per": None, "km_per": None, "gatilho_vdmaeq": None, "notas": []}
    for l in filter(None, (re.sub(r"<[^>]+>", "", x).strip() for x in re.split(r"<br\s*/?>|\n", d))):
        if l.startswith("Fonte:"):
            m = re.search(r"(?:Início da concessão:|assinado em) (\d\d)/(\d\d)/(\d{4})", l)
            if m:
                r["inicio_concessao"] = f"{m[3]}-{m[2]}-{m[1]}"
            r["fonte"] = re.split(r"\. (?:Início da concessão|Prazo contado|Consulta em)", l[6:].strip())[0].rstrip(".")
        elif re.match(r"Segmentos? no PER:", l):
            r["segmento_per"] = l.split(":", 1)[1].strip().rstrip(".")
            m = re.search(r", ([\d.,]+) km\.?$", l)
            if m:
                r["km_per"] = float(m[1].replace(".", "").replace(",", "."))
        elif re.match(r"Prazo do PER: até \w{3}/\d{4} \([^)]*\)\.?$", l):
            m = re.search(r"\((\d+)º ano", l)
            r["ano_concessao"] = int(m[1]) if m else None
        else:
            m = re.search(r"gatilho do (?:PER|contrato): ([\d.]+)(?: a ([\d.]+))? veículos( equivalentes)? por dia( por sentido| em qualquer dos sentidos)?", l)
            if m:
                v = [int(x.replace(".", "")) for x in m.groups()[:2] if x]
                r["gatilho_vdmaeq"] = {"min": v[0], "max": v[-1], "por_sentido": bool(m[4]), "equivalente": bool(m[3])}
            r["notas"].append(l)
    return r


def data_exportacao(kmz):
    """Dia em que o My Maps gerou o KMZ, gravado dentro do próprio arquivo."""
    if kmz.suffix != ".kmz":
        return None
    d = zipfile.ZipFile(kmz).getinfo("doc.kml").date_time
    return datetime.date(*d[:3]).isoformat() if d[0] > 1980 else None  # 1980 = data vazia no zip


def main():
    kmz = Path(sys.argv[1]) if len(sys.argv) > 1 else RAIZ / "dados/mapa.kmz"
    bruto = zipfile.ZipFile(kmz).read("doc.kml") if kmz.suffix == ".kmz" else kmz.read_bytes()
    doc = ET.fromstring(bruto).find(NS + "Document")
    ufs, erros, avisos, feats, ids, vistos = carrega_ufs(), [], [], [], collections.Counter(), {}
    hoje = datetime.date.today().strftime("%Y-%m")
    for pasta in doc.iter(NS + "Folder"):
        cat = categoria(pasta.findtext(NS + "name") or "")
        if not cat:
            continue
        for pm in pasta.findall(NS + "Placemark"):
            nome = re.sub(r"\s+", " ", pm.findtext(NS + "name") or "").strip()
            linhas = [[tuple(round(float(v), 5) for v in t.split(",")[:2]) for t in ls.findtext(NS + "coordinates").split()] for ls in pm.iter(NS + "LineString")]
            if not linhas:
                erros.append(f"{cat}: {nome or '(sem nome)'} não é uma linha")
                continue
            if not nome or re.match(r"(Linha|Line) \d+$", nome):
                erros.append(f"{cat}: linha sem nome perto de {linhas[0][0][::-1]}")
            if nome.count("(") != nome.count(")"):
                erros.append(f"{cat}: parêntese sobrando em {nome!r}")
            km = sum(dist(a, b) for l in linhas for a, b in zip(l, l[1:]))
            por_uf, fora = collections.Counter(), 0
            for l in linhas:
                d, f = km_por_uf(l, ufs)
                por_uf.update(d)
                fora += f
            if not por_uf:
                erros.append(f"{cat}: {nome} está fora do Brasil")
            chave = tuple(linhas[0]) if linhas[0][0] <= linhas[0][-1] else tuple(linhas[0][::-1])
            if chave in vistos:
                erros.append(f"linha repetida: {nome} ({cat}) e {vistos[chave]}")
            vistos[chave] = f"{nome} ({cat})"
            if km < 0.05:
                erros.append(f"{cat}: {nome} tem só {km * 1000:.0f} m")
            base = re.split(r" - (?:até|prazo|sem prazo|obra do)", nome)[0].strip()
            m = re.search(r"\(([^)]*)\)\s*$", base)
            oper = m[1].strip() if m else None
            titulo = re.sub(r"\s*-?\s*\([^)]*\)\s*$", "", base).strip() or base
            tipo, data, ano, sit = prazo(nome)
            if cat == "prevista" and tipo is None:
                avisos.append(f"prevista sem prazo no nome: {nome}")
            if not oper:
                avisos.append(f"sem administração: {titulo} ({cat})")
            vencido = bool(data and data < hoje)
            if vencido:
                avisos.append(f"prazo vencido: {nome} ({cat}, {km:.1f} km)")
            x = descricao(pm.findtext(NS + "description") or "")
            meio = max(linhas, key=len)
            meio = meio[len(meio) // 2]
            slug = re.sub(r"[^a-z0-9]+", "-", sem_acento(titulo)).strip("-") or "trecho"
            tid = f"{slug}-{hashlib.sha1(f'{titulo}|{meio[0]:.2f}|{meio[1]:.2f}'.encode()).hexdigest()[:6]}"
            ids[tid] += 1
            if ids[tid] > 1:
                tid += f"-{ids[tid]}"
            feats.append({"type": "Feature", "id": len(feats) + 1, "properties": {
                "id": tid, "categoria": cat, "titulo": titulo, "rodovias": rodovias(titulo), "administracao": oper,
                "km": round(km, 1), "ufs": dict(por_uf.most_common()), "prazo_tipo": tipo, "prazo": data,
                "ano_concessao": ano or x.pop("ano_concessao", None), "prazo_vencido": vencido, "prazo_situacao": sit,
                **{k: x[k] for k in ("segmento_per", "km_per", "fonte", "inicio_concessao", "gatilho_vdmaeq", "notas")}},
                "geometry": {"type": "LineString", "coordinates": linhas[0]} if len(linhas) == 1 else {"type": "MultiLineString", "coordinates": linhas}})
    res = {"gerado_em": datetime.date.today().isoformat(), "mapa_exportado_em": data_exportacao(kmz), "trechos": len(feats), "km_por_categoria": {}, "km_por_uf": {}, "km_prevista_por_prazo": {}}
    c, u, p = collections.Counter(), collections.defaultdict(collections.Counter), collections.Counter()
    for f in feats:
        q = f["properties"]
        c[q["categoria"]] += q["km"]
        for k, v in q["ufs"].items():
            u[k][q["categoria"]] += v
        if q["categoria"] == "prevista":
            p[q["prazo"][:4] if q["prazo"] else q["prazo_tipo"]] += q["km"]
    res["km_por_categoria"] = {k: round(v, 1) for k, v in c.items()}
    res["km_por_uf"] = {k: {a: round(b, 1) for a, b in v.items()} for k, v in sorted(u.items())}
    res["km_prevista_por_prazo"] = {str(k): round(v, 1) for k, v in sorted(p.items(), key=lambda t: str(t[0]))}
    for a in avisos:
        print("AVISO", a)
    for e in erros:
        print("ERRO", e)
    print(f"\n{len(feats)} trechos | {len(erros)} erros | {len(avisos)} avisos\n{json.dumps(res['km_por_categoria'], ensure_ascii=False)}")
    if erros:
        sys.exit(1)
    out = RAIZ / "public/dados"
    out.mkdir(parents=True, exist_ok=True)
    # Compara com a conversão anterior: quem sumiu continua tendo link.
    anterior, guarda = out / "trechos.geojson", RAIZ / "dados/links-antigos.json"
    antes = json.loads(anterior.read_text("utf-8"))["features"] if anterior.exists() else []
    memoria = links.lembrar(json.loads(guarda.read_text("utf-8")) if guarda.exists() else {}, antes, feats)
    guarda.write_text("{\n" + ",\n".join(f"{json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}" for k, v in memoria.items()) + "\n}\n", "utf-8", newline="\n")
    diario = RAIZ / "dados/novidades.json"
    historico = json.loads(diario.read_text("utf-8")) if diario.exists() else []
    if antes:
        historico = novidades.registrar(historico, res["mapa_exportado_em"] or res["gerado_em"], novidades.comparar(antes, feats))
    diario.write_text(json.dumps(historico, ensure_ascii=False, indent=1) + "\n", "utf-8", newline="\n")
    (out / "links.json").write_text(json.dumps(links.resolver(memoria, feats), indent=0), "utf-8", newline="\n")
    (out / "trechos.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": feats}, ensure_ascii=False, separators=(",", ":")), "utf-8", newline="\n")
    trafego.grava(feats)
    (out / "resumo.json").write_text(json.dumps(res, ensure_ascii=False, indent=1), "utf-8", newline="\n")


if __name__ == "__main__":
    main()
