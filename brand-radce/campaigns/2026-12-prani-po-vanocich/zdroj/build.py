#!/usr/bin/env python3
"""Bannery kampaně „Přání po Vánocích“ (zamčená mřížka z CLAUDE.md, CTA podle Figma šablony).
Spuštění:  python3 build.py   (vytvoří html do ../vystup/_html a PNG přes render.js)"""
import base64, json, os, pathlib
H = pathlib.Path(__file__).parent
A = H / "assets"
OUT = H.parent / "vystup"
FONTS = H.parent.parent / "kondomedie-program" / "zdroj" / "fonts"
(OUT / "_html").mkdir(parents=True, exist_ok=True)

def b64(p): return base64.b64encode(pathlib.Path(p).read_bytes()).decode()
SLON = "data:image/svg+xml;base64," + b64(A / "slon-zakladni.svg")
FONTCSS = f"""
@font-face{{font-family:'IT';font-weight:800;src:url(data:font/ttf;base64,{b64(FONTS/'intertight-extrabold.ttf')})}}
@font-face{{font-family:'RB';font-weight:400;src:url(data:font/ttf;base64,{b64(FONTS/'roboto-regular.ttf')})}}
"""
NB = " "
TH = {  # barevné schéma vln
 "v1": dict(bg="#240A49", head="#FFFFFF", over="#F29BA8", sub="#FFFFFF", cta="#DC004E", glow="#DC004E", glowop=".38"),
 "v2": dict(bg="#FCEAEA", head="#240A49", over="#DC004E", sub="#240A49", cta="#240A49", glow="#F29BA8", glowop=".55"),
}
def dots(w, h, t, seed):
    import random; r = random.Random(seed); s = ""
    col = "#FFCD35" if t == "v1" else "#DC004E"
    n = 0
    while n < 22:
        x, y, rad = r.uniform(0, w), r.uniform(0, h), r.uniform(1.5, 4.5)
        if w == 1350 and x < 620: continue          # desktop: text vlevo bez teček
        if w == 599 and y < 290 and 40 < x < 560: continue  # mobil: text nahoře bez teček
        if w == 599 and y > 650: continue            # mobil: pod scénou čisto kolem CTA
        n += 1
        s += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{rad:.1f}" fill="{col}" opacity="{r.uniform(.15,.55):.2f}"/>'
    return s

def pusinka(cx, cy, w, t, pct="20"):
    h = w * 1000 / 1484; s = w / 1484
    x, y = cx - w / 2, cy - h / 2
    d = "M1483.97 500L1069.81 123.455C888.757 -41.1515 595.212 -41.1515 414.133 123.455L0 500L414.164 876.545C595.212 1041.15 888.757 1041.15 1069.84 876.545L1484 500H1483.97Z"
    fs_small, fs_big, fs_pct = w * .105, w * .40, w * .19
    return (f'<g><path d="{d}" transform="translate({x:.1f} {y:.1f}) scale({s:.4f})" fill="#DC004E"/>'
            f'<text x="{cx}" y="{cy - h*.20:.1f}" text-anchor="middle" font-family="IT" font-weight="800" font-size="{fs_small:.1f}" letter-spacing="{fs_small*.12:.1f}" fill="#fff">SLEVA</text>'
            f'<text x="{cx - fs_big*.20:.1f}" y="{cy + h*.27:.1f}" text-anchor="middle" font-family="IT" font-weight="800" font-size="{fs_big:.1f}" fill="#fff">{pct}</text>'
            f'<text x="{cx + fs_big*.60:.1f}" y="{cy + h*.27:.1f}" text-anchor="middle" font-family="IT" font-weight="800" font-size="{fs_pct:.1f}" fill="#fff">%</text></g>')

def cta(text, t, desktop, W):
    c = TH[t]["cta"]
    y0 = 376 if desktop else 663
    mid = y0 + 28
    return (f'<g id="cta"><rect id="ctar" x="48" y="{y0}" width="300" height="56" rx="28" fill="{c}"/>'
            f'<text id="ctat" x="76" y="{mid + 8.7}" font-family="IT" font-weight="800" font-size="24" fill="#fff" letter-spacing=".5">{text}</text></g>')

def banner(kind, t, over, h1, h2, sub, ctatext, name, pct="20"):
    th = TH[t]; desktop = kind == "d"
    W, Hh = (1350, 480) if desktop else (599, 767)
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{Hh}" viewBox="0 0 {W} {Hh}" id="b">',
           f'<defs><radialGradient id="g" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="{th["glow"]}" stop-opacity="{th["glowop"]}"/><stop offset="1" stop-color="{th["glow"]}" stop-opacity="0"/></radialGradient></defs>',
           f'<rect width="{W}" height="{Hh}" fill="{th["bg"]}"/>']
    if desktop:
        out += [f'<ellipse cx="1030" cy="250" rx="420" ry="330" fill="url(#g)"/>', dots(W, Hh, t, 3)]
        sh = 440; sw = sh * 850.39 / 850.39
        out += [f'<image href="{SLON}" x="{1030 - sw/2 + 20:.0f}" y="{Hh - sh - 8}" width="{sw:.0f}" height="{sh}"/>']
        out += [pusinka(775, 140, 190, t, pct)]
        ax, anchor = 48, "start"
        hl = [145, 212]; sub_y = 268; ov_y = 70; fs_h, fs_o = 62, 25
    else:
        out += [f'<ellipse cx="300" cy="470" rx="330" ry="250" fill="url(#g)"/>', dots(W, Hh, t, 5)]
        sh = 350; sw = sh
        out += [f'<image href="{SLON}" x="{299.5 - sw/2 - 10:.0f}" y="{636 - sh}" width="{sw}" height="{sh}"/>']
        out += [pusinka(500, 352, 150, t, pct)]
        ax, anchor = 299.5, "middle"
        hl = [138, 197]; sub_y = 253; ov_y = 70; fs_h, fs_o = 58, 25
    out += [f'<text x="{ax}" y="{ov_y}" text-anchor="{anchor}" font-family="RB" font-weight="400" font-size="{fs_o}" letter-spacing="{fs_o*.23:.2f}" fill="{th["over"]}" stroke="{th["over"]}" stroke-width=".5">{over}</text>']
    for ln, y in zip((h1, h2), hl):
        out += [f'<text x="{ax}" y="{y}" text-anchor="{anchor}" font-family="IT" font-weight="800" font-size="{fs_h}" fill="{th["head"]}">{ln}</text>']
    out += [f'<text x="{ax}" y="{sub_y}" text-anchor="{anchor}" font-family="RB" font-weight="400" font-size="24" fill="{th["sub"]}">{sub}</text>']
    out += [cta(ctatext, t, desktop, W)]
    out += ["</svg>"]
    center = "" if desktop else "document.getElementById('cta').setAttribute('transform','translate('+(299.5-(w)/2-48)+' 0)');"
    js = f"""document.fonts.ready.then(()=>{{const t=document.getElementById('ctat');const w=t.getComputedTextLength()+56;
document.getElementById('ctar').setAttribute('width',w);{center}document.body.setAttribute('data-ready','1');}});"""
    html = f"<!doctype html><meta charset=utf-8><style>{FONTCSS}body{{margin:0}}</style><body>{''.join(out)}<script>{js}</script></body>"
    (OUT / "_html" / f"{name}.html").write_text(html, encoding="utf-8")
    return dict(name=name, w=W, h=Hh)

def firmy(t, name, pct="20"):
    W, Hh = 900, 600; th = TH[t]
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{Hh}" viewBox="0 0 {W} {Hh}" id="b">',
           f'<defs><radialGradient id="g" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="{th["glow"]}" stop-opacity="{th["glowop"]}"/><stop offset="1" stop-color="{th["glow"]}" stop-opacity="0"/></radialGradient></defs>',
           f'<rect width="{W}" height="{Hh}" fill="{th["bg"]}"/><ellipse cx="450" cy="310" rx="400" ry="300" fill="url(#g)"/>', dots(W, Hh, t, 9),
           f'<image href="{SLON}" x="170" y="40" width="540" height="540"/>', pusinka(700, 130, 210, t, pct), "</svg>"]
    html = f"<!doctype html><meta charset=utf-8><style>{FONTCSS}body{{margin:0}}</style><body>{''.join(out)}<script>document.fonts.ready.then(()=>document.body.setAttribute('data-ready','1'))</script></body>"
    (OUT / "_html" / f"{name}.html").write_text(html, encoding="utf-8")
    return dict(name=name, w=W, h=Hh)

M = NB  # nezlomitelná mezera
jobs = []
# VLNA 1 – povánoční výprodej 25.–31. 12.
for kind, tag in (("d", "desktop-1350x480"), ("m", "mobil-599x767")):
    jobs.append(banner(kind, "v1", "POVÁNOČNÍ VÝPRODEJ", f"−20{M}% do", "31. prosince", f"Splň si přání pro sebe. Končí 31.{M}12.", f"CHCI SLEVU 20{M}%", f"v1-A-{tag}"))
    jobs.append(banner(kind, "v1", f"PŘÁNÍ PO VÁNOCÍCH", "Splň si přání", f"o 20{M}% levněji", f"Od 25. do 31.{M}12. 2026.", "CHCI SPLNIT PŘÁNÍ", f"v1-B-{tag}"))
    # VLNA 2 – novoroční výprodej od 1. 1. 2027 (datum konce [doplnit] není v textu)
    jobs.append(banner(kind, "v2", "NOVÝ ROK, NOVÁ PŘÁNÍ", "Začni rok", f"se slevou 20{M}%", f"Novoroční výprodej od 1.{M}1. 2027.", "CHCI SPLNIT PŘÁNÍ", f"v2-A-{tag}"))
jobs.append(firmy("v1", "v1-firmy-cz-900x600"))
jobs.append(firmy("v2", "v2-firmy-cz-900x600"))
json.dump(jobs, open(OUT / "_html" / "jobs.json", "w"))
print(len(jobs), "banneru pripraveno")
