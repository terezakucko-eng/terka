#!/usr/bin/env python3
"""Bannery „Přání po Vánocích“, 3. návrh: styl „Vánoční bestsellery“ (světle růžové pozadí,
nakreslená scéna vpravo, pusinka nahoře). Scéna je kreslená kódem (bez cizích podkladů).
Spuštění: python3 build3.py && node render.js"""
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
PINK, DARK, CREAM, LPINK, PURPLE, FUCHSIA = "#DC004E", "#240A49", "#FCEAEA", "#F29BA8", "#7E3386", "#B23291"
GREEN, GREEN2, TRUNK = "#8CCBAE", "#6FB594", "#C23A62"
KISS = "M1483.97 500L1069.81 123.455C888.757 -41.1515 595.212 -41.1515 414.133 123.455L0 500L414.164 876.545C595.212 1041.15 888.757 1041.15 1069.84 876.545L1484 500H1483.97Z"

def kiss(cx, cy, w, fill, op=1):
    h = w * 1000 / 1484; s = w / 1484
    return f'<path d="{KISS}" transform="translate({cx-w/2:.1f} {cy-h/2:.1f}) scale({s:.4f})" fill="{fill}" opacity="{op}"/>'

def pusinka(cx, cy, w, pct="20"):
    h = w * 1000 / 1484
    fs_s, fs_b, fs_p = w * .115, w * .40, w * .19
    return (f'<g>{kiss(cx, cy, w, PINK)}'
            f'<text x="{cx}" y="{cy - h*.17:.1f}" text-anchor="middle" font-family="IT" font-weight="800" font-size="{fs_s:.1f}" fill="#fff">SLEVA</text>'
            f'<text x="{cx - fs_b*.20:.1f}" y="{cy + h*.28:.1f}" text-anchor="middle" font-family="IT" font-weight="800" font-size="{fs_b:.1f}" fill="#fff">{pct}</text>'
            f'<text x="{cx + fs_b*.60:.1f}" y="{cy + h*.28:.1f}" text-anchor="middle" font-family="IT" font-weight="800" font-size="{fs_p:.1f}" fill="#fff">%</text></g>')

def star5(cx, cy, R, fill):
    pts = []
    for i in range(10):
        a = math.radians(-90 + i * 36); r = R if i % 2 == 0 else R * .48
        pts.append(f"{cx + r*math.cos(a):.1f},{cy + r*math.sin(a):.1f}")
    return f'<polygon points="{" ".join(pts)}" fill="{fill}" stroke="{fill}" stroke-width="{R*.18:.1f}" stroke-linejoin="round"/>'

def spark(x, y, r, fill="#fff", op=1):
    return f'<path d="M{x} {y-r} Q{x} {y} {x+r} {y} Q{x} {y} {x} {y+r} Q{x} {y} {x-r} {y} Q{x} {y} {x} {y-r}Z" fill="{fill}" opacity="{op}"/>'

# ---------- předměty (dno y=0, střed x=0) ----------
def tree(x, by, s):
    g = [f'<g transform="translate({x} {by}) scale({s})">', f'<ellipse cx="0" cy="4" rx="110" ry="9" fill="{PINK}" opacity=".12"/>',
         f'<rect x="-15" y="-50" width="30" height="50" rx="4" fill="{TRUNK}"/>']
    for top, base, hw in [(-150, -40, 125), (-225, -105, 100), (-300, -175, 72)]:
        g.append(f'<polygon points="{-hw},{base} {hw},{base} 0,{top}" fill="{GREEN}" stroke="{GREEN}" stroke-width="18" stroke-linejoin="round"/>')
        g.append(f'<polygon points="0,{top} {hw},{base} 0,{base}" fill="{GREEN2}" opacity=".55" stroke="{GREEN2}" stroke-width="0"/>')
    g.append(star5(0, -318, 18, "#F25C8E"))
    for ox, oy, r, c in [(-40, -80, 10, CREAM), (45, -95, 9, LPINK), (-70, -60, 8, "#C9A6DE"), (70, -62, 10, CREAM), (0, -125, 9, "#C9A6DE"),
                         (-38, -160, 9, LPINK), (38, -165, 8, CREAM), (-12, -200, 8, CREAM), (22, -215, 8, "#C9A6DE"), (0, -255, 8, LPINK), (-24, -245, 7, CREAM), (-62, -118, 8, CREAM), (62, -128, 8, "#C9A6DE")]:
        g.append(f'<circle cx="{ox}" cy="{oy}" r="{r}" fill="{c}"/>')
    g.append("</g>"); return "".join(g)

def sock(x, y, col, stripe, rot, s=1):
    return (f'<g transform="translate({x} {y}) rotate({rot}) scale({s})"><path d="M-14 -50 L14 -50 L14 -12 Q14 4 32 8 Q40 12 36 24 L-6 24 Q-14 24 -14 12Z" fill="{col}"/>'
            f'<rect x="-14" y="-50" width="28" height="12" rx="3" fill="{stripe}"/></g>')

def box_open(x, by, s):
    g = [f'<g transform="translate({x} {by}) scale({s})">', f'<ellipse cx="0" cy="3" rx="78" ry="7" fill="{PINK}" opacity=".14"/>']
    g.append(sock(-10, -64, GREEN, "#F1DDB0", -8, 1.1))
    g.append(f'<rect x="-62" y="-80" width="124" height="80" rx="5" fill="#E8508C"/>')
    for i in range(5):
        for j in range(3):
            g.append(f'<circle cx="{-46 + i*23}" cy="{-62 + j*22}" r="3.4" fill="#fff" opacity=".8"/>')
    g.append('<rect x="-9" y="-80" width="18" height="80" fill="#F4C95D"/>')
    g.append(f'<g transform="translate(-52 -86) rotate(-24)"><rect x="-6" y="-26" width="130" height="26" rx="5" fill="#F1DDB0"/><rect x="50" y="-26" width="18" height="26" fill="#F4C95D"/></g>')
    g.append("</g>"); return "".join(g)

def wrapped(x, by, w, h, col, rib, rot=0):
    return (f'<g transform="translate({x} {by}) rotate({rot})"><rect x="{-w/2}" y="{-h}" width="{w}" height="{h}" rx="4" fill="{col}"/>'
            f'<rect x="-5" y="{-h}" width="10" height="{h}" fill="{rib}"/><rect x="{-w/2}" y="{-h/2-5}" width="{w}" height="10" fill="{rib}"/>'
            f'<ellipse cx="-11" cy="{-h-5}" rx="12" ry="7" fill="{rib}" transform="rotate(-20 -11 {-h-5})"/><ellipse cx="11" cy="{-h-5}" rx="12" ry="7" fill="{rib}" transform="rotate(20 11 {-h-5})"/></g>')

def cane_sock(x, by, rot):
    g = [f'<g transform="translate({x} {by}) rotate({rot})">']
    for i in range(6):
        g.append(f'<rect x="{-40 + i*14}" y="-16" width="14" height="30" fill="{"#fff" if i%2 else "#F27AA0"}"/>')
    g.append(f'<path d="M-40 -16 L-40 14" stroke="none"/><rect x="38" y="-16" width="6" height="30" fill="#F27AA0"/></g>'); return "".join(g)

def balloon(x, y, c, s=1, rot=0):
    return (f'<g transform="translate({x} {y}) rotate({rot}) scale({s})"><path d="M0 62 C-6 110 8 140 0 190" stroke="{DARK}" stroke-opacity=".35" stroke-width="2" fill="none"/>'
            f'<ellipse cx="0" cy="0" rx="46" ry="58" fill="{c}"/><path d="M-6 60 L6 60 L0 70Z" fill="{c}"/><ellipse cx="-16" cy="-20" rx="9" ry="18" fill="#fff" opacity=".35" transform="rotate(20 -16 -20)"/></g>')

def party_hat(x, by, c, s=1):
    return (f'<g transform="translate({x} {by}) scale({s})"><polygon points="-34,0 34,0 0,-95" fill="{c}"/><circle cx="0" cy="-98" r="9" fill="#fff"/>'
            f'<polygon points="-22,-30 22,-30 17,-47 -17,-47" fill="#fff" opacity=".7"/></g>')

def confetti(rng, n, box, avoid=None):
    x0, y0, x1, y1 = box; s = ""; k = 0
    while k < n:
        x, y = rng.uniform(x0, x1), rng.uniform(y0, y1)
        if avoid and avoid(x, y): continue
        k += 1; c = rng.choice((PINK, PURPLE, LPINK, "#F4C95D", GREEN)); a = rng.uniform(0, 180)
        if rng.random() < .35: s += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{rng.uniform(3,5.5):.1f}" fill="{c}" opacity=".9"/>'
        else:
            w, h = rng.uniform(8, 15), rng.uniform(4, 6.5)
            s += f'<rect x="{x-w/2:.0f}" y="{y-h/2:.0f}" width="{w:.0f}" height="{h:.0f}" rx="1.5" fill="{c}" opacity=".9" transform="rotate({a:.0f} {x:.0f} {y:.0f})"/>'
    return s

# ---------- scény ----------
def scene_xmas(d, rng):
    if d:
        return "".join([tree(1170, 452, 1.1), box_open(1000, 452, 1.15), wrapped(1115, 452, 52, 40, "#9A5BB5", "#F4C95D", -6), cane_sock(1296, 440, -14), sock(1250, 452, "#B79BD3", "#fff", 8, .9),
                        wrapped(930, 452, 46, 34, "#F27AA0", "#fff", 5)])
    return "".join([tree(380, 600, .95), box_open(160, 600, 1.0), wrapped(262, 600, 46, 36, "#9A5BB5", "#F4C95D", -6), cane_sock(525, 590, -14), sock(478, 600, "#B79BD3", "#fff", 8, .85)])

def scene_ny(d, rng):
    if d:
        b = [balloon(1000, 170, PINK, 1.15, -8), balloon(1110, 120, FUCHSIA, 1.0, 6), balloon(1205, 190, LPINK, 1.2, -4), balloon(1290, 125, PURPLE, .95, 8), balloon(1160, 255, "#F4C95D", .9, 4)]
        return "".join(b) + "".join([box_open(1080, 452, 1.15), wrapped(1210, 452, 62, 50, "#9A5BB5", "#F4C95D", -4), party_hat(1295, 452, PINK, 1.1), wrapped(960, 452, 46, 34, "#F27AA0", "#fff", 5)]) + confetti(rng, 40, (880, 20, 1340, 440), lambda x, y: y > 300 and x < 1000)
    b = [balloon(130, 420, PINK, 1.0, -8), balloon(235, 380, FUCHSIA, .85, 6), balloon(335, 440, LPINK, 1.05, -4), balloon(450, 385, PURPLE, .9, 8), balloon(530, 450, "#F4C95D", .85, 4)]
    return "".join(b) + "".join([box_open(170, 600, 1.05), wrapped(300, 600, 56, 44, "#9A5BB5", "#F4C95D", -4), party_hat(400, 600, PINK, 1.05), wrapped(485, 600, 50, 38, "#F27AA0", "#fff", 5)]) + confetti(rng, 36, (20, 300, 580, 600), lambda x, y: (y < 330) or (y > 500))

def banner(kind, scene, over, h1, h2, sub, ctatext, name):
    d = kind == "d"; W, Hh = (1350, 480) if d else (599, 767)
    rng = random.Random(7 if d else 8)
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{Hh}" viewBox="0 0 {W} {Hh}" id="b">',
         f'<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF6F8"/><stop offset="1" stop-color="#FADCE5"/></linearGradient></defs>',
         f'<rect width="{W}" height="{Hh}" fill="url(#bg)"/>']
    if d:
        o += [kiss(120, 470, 560, "#F9C7D4", .55), kiss(1020, 120, 520, "#fff", .55)]
        o += [scene(True, rng), pusinka(750, 150, 250)]
        ax, anc = 48, "start"; ov, hl, sy = 72, (145, 215), 272; cy0, cy1 = 344, 432
    else:
        o += [kiss(80, 720, 520, "#F9C7D4", .55), kiss(420, 470, 560, "#fff", .55)]
        o += [scene(False, rng), pusinka(120, 384, 185)]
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

def firmy(scene, name):
    W, Hh = 900, 600; rng = random.Random(5)
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{Hh}" viewBox="0 0 {W} {Hh}"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF6F8"/><stop offset="1" stop-color="#FADCE5"/></linearGradient></defs>',
         f'<rect width="{W}" height="{Hh}" fill="url(#bg)"/>', kiss(130, 560, 560, "#F9C7D4", .55), kiss(560, 300, 700, "#fff", .55)]
    if scene == "xmas":
        o += [tree(540, 560, 1.45), box_open(280, 560, 1.5), wrapped(410, 560, 60, 46, "#9A5BB5", "#F4C95D", -6), cane_sock(800, 548, -12), sock(750, 560, "#B79BD3", "#fff", 8, 1.1)]
    else:
        o += [balloon(300, 210, PINK, 1.5, -8), balloon(450, 150, FUCHSIA, 1.3, 6), balloon(600, 220, LPINK, 1.55, -4), balloon(740, 160, PURPLE, 1.25, 8), box_open(330, 560, 1.5), wrapped(500, 560, 70, 56, "#9A5BB5", "#F4C95D", -4), party_hat(640, 560, PINK, 1.4)]
    o += [pusinka(130, 135, 230), "</svg>"]
    (OUT / "_html" / f"{name}.html").write_text(f"<!doctype html><meta charset=utf-8><style>{FONTCSS}body{{margin:0}}</style><body>{''.join(o)}<script>document.fonts.ready.then(()=>document.body.setAttribute('data-ready','1'))</script></body>", encoding="utf-8")
    return dict(name=name, w=W, h=Hh)

M = " "
jobs = []
for kind, tag in (("d", "desktop-1350x480"), ("m", "mobil-599x767")):
    jobs.append(banner(kind, scene_xmas, "PŘÁNÍ PO VÁNOCÍCH", "Splň si přání", f"o 20{M}% levněji", f"Od 25. do 31.{M}12. 2026.", "CHCI SPLNIT PŘÁNÍ", f"P1-stromek-{tag}"))
    jobs.append(banner(kind, scene_xmas, "POVÁNOČNÍ VÝPRODEJ", f"−20{M}% do", "31. prosince", f"Splň si přání pro sebe. Končí 31.{M}12.", f"CHCI SLEVU 20{M}%", f"P2-vyprodej-{tag}"))
    jobs.append(banner(kind, scene_ny, "NOVÝ ROK, NOVÁ PŘÁNÍ", "Začni rok", f"se slevou 20{M}%", f"Novoroční výprodej od 1.{M}1. 2027.", "CHCI SPLNIT PŘÁNÍ", f"P3-novyrok-{tag}"))
jobs.append(firmy("xmas", "P1-firmy-cz-900x600"))
jobs.append(firmy("ny", "P3-firmy-cz-900x600"))
json.dump(jobs, open(OUT / "_html" / "jobs.json", "w"))
print(len(jobs), "připraveno")
