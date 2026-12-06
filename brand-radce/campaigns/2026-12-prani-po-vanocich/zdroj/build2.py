#!/usr/bin/env python3
"""Bannery „Přání po Vánocích“, 2. návrh: styl podle Figmy (Nestydo, PPC bannery),
motivy dokreslené (bez produktových fotek). Spuštění: python3 build2.py && node render.js"""
import base64, json, math, pathlib, random
H = pathlib.Path(__file__).parent
OUT = H.parent / "vystup"
FONTS = H.parent.parent / "kondomedie-program" / "zdroj" / "fonts"
(OUT / "_html").mkdir(parents=True, exist_ok=True)
b64 = lambda p: base64.b64encode(pathlib.Path(p).read_bytes()).decode()
FONTCSS = f"""
@font-face{{font-family:'IT';font-weight:800;src:url(data:font/ttf;base64,{b64(FONTS/'intertight-extrabold.ttf')})}}
@font-face{{font-family:'RB';font-weight:400;src:url(data:font/ttf;base64,{b64(FONTS/'roboto-regular.ttf')})}}
"""
PINK, DARK, BG, CREAM, LPINK, PURPLE, FUCHSIA = "#DC004E", "#240A49", "#E5D6E7", "#FCEAEA", "#F29BA8", "#7E3386", "#B23291"
KISS = "M1483.97 500L1069.81 123.455C888.757 -41.1515 595.212 -41.1515 414.133 123.455L0 500L414.164 876.545C595.212 1041.15 888.757 1041.15 1069.84 876.545L1484 500H1483.97Z"
NB = " "

def kiss(cx, cy, w, fill, op=1, extra=""):
    h = w * 1000 / 1484; s = w / 1484
    return f'<path d="{KISS}" transform="translate({cx-w/2:.1f} {cy-h/2:.1f}) scale({s:.4f})" fill="{fill}" opacity="{op}" {extra}/>'

def spark(x, y, r, fill="#fff", op=1):
    return (f'<path d="M{x} {y-r} Q{x} {y} {x+r} {y} Q{x} {y} {x} {y+r} Q{x} {y} {x-r} {y} Q{x} {y} {x} {y-r}Z" fill="{fill}" opacity="{op}"/>')

def star5(cx, cy, R, fill, rot=0):
    pts = []
    for i in range(10):
        a = math.radians(-90 + rot + i * 36); r = R if i % 2 == 0 else R * .48
        pts.append(f"{cx + r*math.cos(a):.1f},{cy + r*math.sin(a):.1f}")
    return f'<polygon points="{" ".join(pts)}" fill="{fill}" stroke="{fill}" stroke-width="{R*.16:.1f}" stroke-linejoin="round"/>'

def confetti(rng, n, box, avoid=None, cols=(PINK, PURPLE, LPINK, DARK, "#fff")):
    x0, y0, x1, y1 = box; s = ""; k = 0
    while k < n:
        x, y = rng.uniform(x0, x1), rng.uniform(y0, y1)
        if avoid and avoid(x, y): continue
        k += 1; c = rng.choice(cols); a = rng.uniform(0, 180)
        if rng.random() < .35:
            s += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{rng.uniform(3,6):.1f}" fill="{c}" opacity=".85"/>'
        else:
            w, h = rng.uniform(8, 16), rng.uniform(4, 7)
            s += f'<rect x="{x-w/2:.0f}" y="{y-h/2:.0f}" width="{w:.0f}" height="{h:.0f}" rx="1.5" fill="{c}" opacity=".9" transform="rotate({a:.0f} {x:.0f} {y:.0f})"/>'
    return s

def pusinka(cx, cy, w, pct="20", rot=0):
    h = w * 1000 / 1484
    fs_s, fs_b, fs_p = w * .115, w * .40, w * .19
    return (f'<g transform="rotate({rot} {cx} {cy})">{kiss(cx, cy, w, PINK)}'
            f'<text x="{cx}" y="{cy - h*.17:.1f}" text-anchor="middle" font-family="IT" font-weight="800" font-size="{fs_s:.1f}" fill="#fff">SLEVA</text>'
            f'<text x="{cx - fs_b*.20:.1f}" y="{cy + h*.28:.1f}" text-anchor="middle" font-family="IT" font-weight="800" font-size="{fs_b:.1f}" fill="#fff">{pct}</text>'
            f'<text x="{cx + fs_b*.60:.1f}" y="{cy + h*.28:.1f}" text-anchor="middle" font-family="IT" font-weight="800" font-size="{fs_p:.1f}" fill="#fff">%</text></g>')

# ---------- motivy (lokální souřadnice, dno v y=0, střed x=0) ----------
def gift(cx, by, s, rng):
    g = [f'<g transform="translate({cx} {by}) scale({s})">']
    g += ['<defs><linearGradient id="beam" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>']
    g += ['<polygon points="-105,-185 105,-185 200,-470 -200,-470" fill="url(#beam)"/>']       # světelný kužel
    g += [f'<ellipse cx="0" cy="8" rx="170" ry="16" fill="{DARK}" opacity=".18"/>']          # stín
    g += [f'<rect x="-125" y="-180" width="250" height="180" rx="10" fill="{PINK}"/>',
          f'<rect x="55" y="-180" width="70" height="180" rx="10" fill="#B8003F"/>',
          f'<rect x="-22" y="-180" width="44" height="180" fill="{CREAM}"/>']
    g += [f'<ellipse cx="0" cy="-180" rx="125" ry="14" fill="{DARK}"/>', f'<ellipse cx="0" cy="-182" rx="105" ry="9" fill="{FUCHSIA}"/>']  # otevřený vršek
    # odklopené víko
    g += [f'<g transform="translate(-70 -90) rotate(-16)">',
          f'<rect x="-140" y="-250" width="280" height="62" rx="10" fill="{FUCHSIA}"/>',
          f'<rect x="-22" y="-250" width="44" height="62" fill="{CREAM}"/>',
          f'<ellipse cx="-42" cy="-268" rx="44" ry="26" fill="{CREAM}" transform="rotate(-24 -42 -268)"/>',
          f'<ellipse cx="42" cy="-268" rx="44" ry="26" fill="{CREAM}" transform="rotate(24 42 -268)"/>',
          f'<circle cx="0" cy="-258" r="15" fill="{LPINK}"/></g>']
    # jiskry
    for x, y, r, c in [(-70, -250, 26, "#fff"), (75, -300, 34, "#fff"), (-150, -340, 18, LPINK), (150, -230, 20, LPINK), (10, -400, 22, "#fff"), (-110, -450, 14, "#fff"), (120, -440, 16, LPINK), (-190, -190, 12, "#fff")]:
        g.append(spark(x, y, r, c))
    g += [confetti(rng, 22, (-220, -390, 220, -190), avoid=lambda x, y: abs(x) < 60 and y > -260)]
    g.append("</g>"); return "".join(g)

def wishstar(cx, cy, s, rng):
    g = [f'<g transform="translate({cx} {cy}) scale({s})">']
    g += [f'<defs><linearGradient id="tail" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{PINK}" stop-opacity="0"/><stop offset="1" stop-color="{PINK}" stop-opacity=".9"/></linearGradient>'
          f'<linearGradient id="tail2" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{PURPLE}" stop-opacity="0"/><stop offset="1" stop-color="{PURPLE}" stop-opacity=".85"/></linearGradient></defs>']
    # chvost ze stuh (od hvězdy doprava nahoru)
    g += [f'<path d="M0 0 C90 -40 200 -30 330 -150" stroke="url(#tail)" stroke-width="46" fill="none" stroke-linecap="round"/>',
          f'<path d="M-8 18 C90 10 210 30 340 -60" stroke="url(#tail2)" stroke-width="30" fill="none" stroke-linecap="round"/>',
          f'<path d="M10 -18 C110 -90 190 -110 300 -250" stroke="{LPINK}" stroke-opacity=".6" stroke-width="16" fill="none" stroke-linecap="round"/>']
    g += [star5(0, 0, 118, PINK, -14), star5(-6, -4, 70, "#FF4B86", -14), spark(-40, -50, 26, "#fff", .95)]
    for x, y, r, c in [(150, 60, 24, "#fff"), (250, -20, 18, LPINK), (-150, -110, 22, "#fff"), (-130, 120, 16, PURPLE), (330, 40, 26, "#fff"), (60, -190, 16, "#fff"), (260, -210, 20, "#fff")]:
        g.append(spark(x, y, r, c))
    g += [confetti(rng, 26, (-200, -190, 380, 220), avoid=lambda x, y: math.hypot(x, y) < 150 or (x > 20 and -80 < y < 40 and x < 330))]
    g.append("</g>"); return "".join(g)

def year2027(cx, cy, size, rng):
    g = []
    x = cx
    g += [f'<text x="{cx+8}" y="{cy+10}" text-anchor="middle" font-family="IT" font-weight="800" font-size="{size}" fill="{PURPLE}" opacity=".35">2027</text>',
          f'<text x="{cx}" y="{cy}" text-anchor="middle" font-family="IT" font-weight="800" font-size="{size}" fill="#fff" stroke="{PINK}" stroke-width="{size*.035:.1f}" stroke-linejoin="round" paint-order="stroke">2027</text>']
    return "".join(g)

def streamers(box, rng, n=3):
    x0, y0, x1, y1 = box; s = ""
    for i in range(n):
        c = [PINK, PURPLE, LPINK][i % 3]
        xa = rng.uniform(x0, x1)
        s += f'<path d="M{xa:.0f} {y0} C{xa-60:.0f} {y0+(y1-y0)*.3:.0f} {xa+70:.0f} {y0+(y1-y0)*.6:.0f} {xa-20:.0f} {y1}" stroke="{c}" stroke-width="8" fill="none" stroke-linecap="round" opacity=".75"/>'
    return s

# ---------- banner ----------
def banner(kind, motif, over, h1, h2, sub, ctatext, name, pct="20"):
    d = kind == "d"; W, Hh = (1350, 480) if d else (599, 767)
    rng = random.Random(hash(motif) % 1000 + (1 if d else 2))
    rng = random.Random({"gift": 11, "star": 22, "year": 33}[motif] + (0 if d else 7))
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{Hh}" viewBox="0 0 {W} {Hh}" id="b">',
         f'<defs><radialGradient id="g" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>',
         f'<rect width="{W}" height="{Hh}" fill="{BG}"/>']
    if d:
        o += [f'<ellipse cx="1030" cy="260" rx="470" ry="340" fill="url(#g)"/>', kiss(1030, 270, 760, "#fff", .55)]
        if motif == "gift": o += [gift(1135, 452, .98, rng), pusinka(745, 150, 250)]
        if motif == "star": o += [wishstar(1000, 250, 1.1, rng), pusinka(745, 150, 250)]
        if motif == "year": o += [streamers((700, -10, 1330, 200), rng, 4), year2027(1010, 300, 250, rng), confetti(rng, 40, (650, 20, 1330, 460), avoid=lambda x, y: x < 700 or (880 < x < 1180 and 130 < y < 320)), spark(1290, 70, 28, PINK), spark(700, 400, 22, "#fff"), spark(1200, 420, 30, "#fff"), pusinka(1190, 388, 190)]
        ax, anc = 48, "start"; ov, hl, sy = 72, (145, 215), 272; cy0, cy1 = 344, 432
    else:
        o += [f'<ellipse cx="300" cy="470" rx="360" ry="260" fill="url(#g)"/>', kiss(300, 470, 700, "#fff", .55)]
        if motif == "gift": o += [gift(250, 598, .76, rng), pusinka(480, 400, 190)]
        if motif == "star": o += [wishstar(300, 500, .85, rng), pusinka(125, 385, 190)]
        if motif == "year": o += [streamers((40, 300, 560, 400), rng, 4), year2027(255, 520, 175, rng), confetti(rng, 40, (20, 320, 580, 606), avoid=lambda x, y: 120 < x < 480 and 380 < y < 540), spark(60, 360, 24, PINK), spark(550, 590, 24, "#fff"), pusinka(505, 440, 140)]
        ax, anc = 299.5, "middle"; ov, hl, sy = 72, (145, 215), 272; cy0, cy1 = 628, 716
    o += [f'<text x="{ax}" y="{ov}" text-anchor="{anc}" font-family="RB" font-weight="400" font-size="26" letter-spacing="5.2" fill="{DARK}" stroke="{DARK}" stroke-width=".7">{over}</text>']
    for ln, y in zip((h1, h2), hl):
        o += [f'<text x="{ax}" y="{y}" text-anchor="{anc}" font-family="IT" font-weight="800" font-size="64" fill="{PINK}">{ln}</text>']
    o += [f'<text x="{ax}" y="{sy}" text-anchor="{anc}" font-family="RB" font-weight="400" font-size="22" fill="{DARK}">{sub}</text>']
    mid = (cy0 + cy1) / 2
    o += [f'<g id="cta"><rect id="ctar" x="48" y="{cy0}" width="300" height="{cy1-cy0}" rx="44" fill="{DARK}"/>'
          f'<text id="ctat" x="96" y="{mid + 13}" font-family="IT" font-weight="800" font-size="36" fill="#fff">{ctatext}</text></g></svg>']
    center = "" if d else "document.getElementById('cta').setAttribute('transform','translate('+(299.5-w/2-48)+' 0)');"
    js = f"""document.fonts.ready.then(()=>{{const t=document.getElementById('ctat');const w=t.getComputedTextLength()+96;
document.getElementById('ctar').setAttribute('width',w);{center}document.body.setAttribute('data-ready','1');}});"""
    (OUT / "_html" / f"{name}.html").write_text(f"<!doctype html><meta charset=utf-8><style>{FONTCSS}body{{margin:0}}</style><body>{''.join(o)}<script>{js}</script></body>", encoding="utf-8")
    return dict(name=name, w=W, h=Hh)

def firmy(motif, name):
    W, Hh = 900, 600; rng = random.Random(5)
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{Hh}" viewBox="0 0 {W} {Hh}" id="b">',
         f'<defs><radialGradient id="g" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>',
         f'<rect width="{W}" height="{Hh}" fill="{BG}"/><ellipse cx="450" cy="310" rx="440" ry="320" fill="url(#g)"/>', kiss(450, 320, 760, "#fff", .5)]
    o += [gift(440, 560, 1.0, rng) if motif == "gift" else wishstar(430, 330, 1.25, rng), pusinka(730, 135, 230), "</svg>"]
    (OUT / "_html" / f"{name}.html").write_text(f"<!doctype html><meta charset=utf-8><style>{FONTCSS}body{{margin:0}}</style><body>{''.join(o)}<script>document.fonts.ready.then(()=>document.body.setAttribute('data-ready','1'))</script></body>", encoding="utf-8")
    return dict(name=name, w=W, h=Hh)

M = NB
jobs = []
for kind, tag in (("d", "desktop-1350x480"), ("m", "mobil-599x767")):
    jobs.append(banner(kind, "gift", "PŘÁNÍ PO VÁNOCÍCH", "Splň si přání", f"o 20{M}% levněji", f"Od 25. do 31.{M}12. 2026.", "CHCI SPLNIT PŘÁNÍ", f"N1-darek-{tag}"))
    jobs.append(banner(kind, "star", "POVÁNOČNÍ VÝPRODEJ", f"−20{M}% do", "31. prosince", f"Splň si přání pro sebe. Končí 31.{M}12.", f"CHCI SLEVU 20{M}%", f"N2-hvezda-{tag}"))
    jobs.append(banner(kind, "year", "NOVÝ ROK, NOVÁ PŘÁNÍ", "Začni rok", f"se slevou 20{M}%", f"Novoroční výprodej od 1.{M}1. 2027.", "CHCI SPLNIT PŘÁNÍ", f"N3-2027-{tag}"))
jobs.append(firmy("gift", "N1-firmy-cz-900x600"))
jobs.append(firmy("star", "N2-firmy-cz-900x600"))
json.dump(jobs, open(OUT / "_html" / "jobs.json", "w"))
print(len(jobs), "připraveno")
