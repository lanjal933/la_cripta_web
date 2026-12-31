# Dibuja las medallas y los fondos de placa de personaje (SVG con volumen: biseles, luces y sombras).
# Uso, desde la raíz de la web: python tools/placas/build.py
import math, os

OUT_M, OUT_P = 'images/medallas', 'images/placas'
os.makedirs(OUT_M, exist_ok=True)
os.makedirs(OUT_P, exist_ok=True)

# Metales: (brillo, claro, medio, sombra, fondo)
METAL = {
    'oro':    ('#fff6cf', '#ffd766', '#d99a1e', '#9a640a', '#4d3003'),
    'plata':  ('#ffffff', '#dfe6ef', '#a6b2c1', '#6b7789', '#343c49'),
    'bronce': ('#ffe3c7', '#e8a56a', '#b86e36', '#7c4319', '#3d1e07'),
    'obsid':  ('#e4d8ff', '#9d83e0', '#5a3fa6', '#33216b', '#160c36'),
}
ENAMEL = {'violeta': ('#a77bff', '#4b23a8', '#1c0b4d'), 'rojo': ('#ff7a85', '#a81f3c', '#45071a'),
          'verde': ('#63e6a6', '#107a52', '#04301f'), 'azul': ('#6fc2ff', '#1b5fae', '#08244a'),
          'negro': ('#6a6488', '#2a2540', '#0c0a17')}


def pts(cx, cy, r, n, rot=-90, r2=None):
    out = []
    steps = n if r2 is None else n * 2
    for i in range(steps):
        a = math.radians(rot + 360 * i / steps)
        rr = r if r2 is None or i % 2 == 0 else r2
        out.append(f'{cx + rr * math.cos(a):.1f},{cy + rr * math.sin(a):.1f}')
    return ' '.join(out)


def defs(m, e):
    hi, l, mid, sh, deep = METAL[m]
    e1, e2, e3 = ENAMEL[e]
    return f'''<defs>
<linearGradient id="m" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{hi}"/><stop offset=".22" stop-color="{l}"/><stop offset=".48" stop-color="{mid}"/><stop offset=".62" stop-color="{l}"/><stop offset=".82" stop-color="{sh}"/><stop offset="1" stop-color="{mid}"/></linearGradient>
<linearGradient id="mi" x1="1" y1="1" x2="0" y2="0"><stop offset="0" stop-color="{hi}"/><stop offset=".35" stop-color="{mid}"/><stop offset="1" stop-color="{deep}"/></linearGradient>
<radialGradient id="e" cx=".36" cy=".28" r=".85"><stop offset="0" stop-color="{e1}"/><stop offset=".55" stop-color="{e2}"/><stop offset="1" stop-color="{e3}"/></radialGradient>
<linearGradient id="gl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".62"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<linearGradient id="rb" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="{e3}"/><stop offset=".3" stop-color="{e1}"/><stop offset=".55" stop-color="{e2}"/><stop offset="1" stop-color="{e3}"/></linearGradient>
<filter id="s" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="7" stdDeviation="6" flood-color="#000" flood-opacity=".45"/></filter>
<filter id="s2" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="0" dy="3" stdDeviation="1.8" flood-color="{deep}" flood-opacity=".85"/></filter>
</defs>'''


def ribbon():
    def tail(d, stripe):
        return f'<path d="{d}" fill="url(#rb)"/><path d="{stripe}" stroke="url(#m)" stroke-width="7" fill="none"/>'
    return ('<g filter="url(#s)">'
            + tail('M66 150 L42 244 L72 230 L92 250 L118 168 Z', 'M84 158 L62 236')
            + tail('M190 150 L214 244 L184 230 L164 250 L138 168 Z', 'M172 158 L194 236') + '</g>')


def emboss(shape):
    """Relieve: sombra hacia abajo, cara metálica y filo de luz."""
    return (f'<g filter="url(#s2)" fill="url(#m)">{shape}</g>'
            f'<g fill="none" stroke="#fff" stroke-opacity=".55" stroke-width=".9">{shape}</g>')


def text(x, y, size, s, spacing=1):
    a = f'x="{x}" y="{y}" text-anchor="middle" font-family="Georgia,\'Times New Roman\',serif" font-weight="700" font-size="{size}" letter-spacing="{spacing}"'
    return (f'<text {a} dy="3" fill="#000" fill-opacity=".55">{s}</text>'
            f'<text {a} fill="url(#m)" stroke="#000" stroke-opacity=".35" stroke-width=".8">{s}</text>'
            f'<text {a} dy="-.8" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width=".6">{s}</text>')


def body(shape):
    """Contorno de la medalla: borde grueso, bisel interior y esmalte."""
    if shape == 'circulo':
        o = lambda r, extra='': f'<circle cx="128" cy="108" r="{r}" {extra}/>'
    else:
        n, rot = {'hex': (6, -90), 'oct': (8, -67.5), 'sol': (16, -90)}[shape]
        def o(r, extra=''):
            if shape == 'sol' and r >= 90:
                return f'<polygon points="{pts(128, 108, r + 8, n, rot, r - 8)}" stroke-linejoin="round" {extra}/>'
            return (f'<polygon points="{pts(128, 108, r, n, rot)}" stroke-linejoin="round" {extra}/>' if shape != 'sol'
                    else f'<circle cx="128" cy="108" r="{r}" {extra}/>')
    return ('<g filter="url(#s)">' + o(96, 'fill="url(#m)"') + '</g>'
            + o(96, 'fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.5"')
            + o(82, 'fill="url(#mi)"') + o(75, 'fill="url(#m)"') + o(68, 'fill="url(#e)"')
            + o(68, 'fill="none" stroke="#000" stroke-opacity=".45" stroke-width="3"'))


GLOSS = ('<path d="M66 92 C74 52 108 40 130 40 C160 40 186 60 192 90 C166 74 140 70 112 76 C92 80 76 86 66 92 Z" fill="url(#gl)" opacity=".5"/>')


def spark(x, y, r):
    return f'<polygon points="{pts(x, y, r, 4, -90, r * .18)}" fill="#fff"/>'


def d20(cx, cy, r):
    """Gema d20 facetada, cada cara con su luz."""
    v = [(cx + r * math.cos(math.radians(a)), cy + r * math.sin(math.radians(a))) for a in range(-90, 270, 60)]
    ir = r * .58
    t = [(cx + ir * math.cos(math.radians(a)), cy + ir * math.sin(math.radians(a))) for a in (-90, 30, 150)]
    p = lambda *q: ' '.join(f'{x:.1f},{y:.1f}' for x, y in q)
    faces = [(p(t[0], t[1], t[2]), .10), (p(v[0], v[1], t[0]), .42), (p(v[0], t[0], v[5]), .62), (p(v[1], t[1], t[0]), .22),
             (p(v[1], v[2], t[1]), .02), (p(v[2], v[3], t[1]), -.28), (p(v[3], t[2], t[1]), -.18), (p(v[3], v[4], t[2]), -.34),
             (p(v[4], v[5], t[2]), .12), (p(v[5], t[0], t[2]), .30)]
    out = f'<polygon points="{p(*v)}" fill="url(#m)" filter="url(#s2)"/>'
    for q, k in faces:
        out += f'<polygon points="{q}" fill="{"#fff" if k > 0 else "#000"}" fill-opacity="{abs(k) * 1.15:.2f}" stroke="#fff6cf" stroke-width="1.1" stroke-linejoin="round"/>'
    return out


def laurel(cx, cy, r):
    out = ''
    for side in (1, -1):
        for i in range(7):
            a = math.radians(90 + side * (26 + i * 17))
            x, y = cx + r * math.cos(a), cy + r * math.sin(a)
            rot = math.degrees(a) + (90 if side > 0 else -90) + side * -28
            out += f'<ellipse cx="{x:.1f}" cy="{y:.1f}" rx="{8 - i * .45:.1f}" ry="{3.4 - i * .18:.1f}" transform="rotate({rot:.0f} {x:.1f} {y:.1f})"/>'
    return emboss(out)


ICON = {
    'bota': '<path d="M104 66h30v46l26 12c10 5 10 20-2 20h-54z"/><rect x="100" y="146" width="66" height="8" rx="3"/>',
    'espada': '<path d="M128 52l11 16v54h-22V68z"/><rect x="100" y="122" width="56" height="10" rx="5"/><rect x="122" y="132" width="12" height="20"/><circle cx="128" cy="157" r="7"/>',
    'corona': '<path d="M86 134l-6-58 28 24 20-38 20 38 28-24-6 58z"/><rect x="86" y="140" width="84" height="12" rx="4"/>',
    'estrella': f'<polygon points="{pts(128, 108, 50, 5, -90, 21)}"/>',
    'llave': '<path d="M128 56a26 26 0 0 1 8 51v19h14v11h-14v7h11v12h-27v-49a26 26 0 0 1 8-51zm0 15a11 11 0 1 0 0 22 11 11 0 0 0 0-22z"/>',
    'libro': '<path d="M78 76c20-10 38-6 48 4v70c-12-9-30-11-48-4zM178 76c-20-10-38-6-48 4v70c12-9 30-11 48-4z"/>',
    'mano': f'<path d="M128 66c12-18 48-12 48 18 0 28-32 46-48 64-16-18-48-36-48-64 0-30 36-36 48-18z"/>',
    'copa': '<path d="M100 62h56v30c0 20-12 32-28 32s-28-12-28-32zM96 70H80c0 22 8 30 22 32l-3-9c-7-3-10-8-10-14h7zM160 70h16c0 22-8 30-22 32l3-9c7-3 10-8 10-14h-7z"/><rect x="121" y="122" width="14" height="20"/><rect x="104" y="140" width="48" height="12" rx="3"/>',
}


def medal(mid, metal, enamel, shape, content, extra=''):
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">{defs(metal, enamel)}{ribbon()}{body(shape)}'
           f'{content}{GLOSS}{extra}{spark(56, 66, 13)}{spark(190, 156, 7)}</svg>')
    open(f'{OUT_M}/{mid}.svg', 'w', encoding='utf-8').write(svg)


# La medalla 2026: sol de oro, esmalte violeta, gema d20, laurel y la fecha en relieve
beads = ''.join(f'<circle cx="{128 + 89 * math.cos(math.radians(a)):.1f}" cy="{108 + 89 * math.sin(math.radians(a)):.1f}" r="2.7"/>' for a in range(0, 360, 10))
rays = ''.join(f'<polygon points="128,108 {128 + 68 * math.cos(math.radians(a - 5)):.1f},{108 + 68 * math.sin(math.radians(a - 5)):.1f} {128 + 68 * math.cos(math.radians(a + 5)):.1f},{108 + 68 * math.sin(math.radians(a + 5)):.1f}"/>' for a in range(0, 360, 24))
plaque = ('<g filter="url(#s)"><path d="M58 164h140l18 20-18 20H58l-18-20z" fill="url(#m)"/></g>'
          '<path d="M64 169h128l13 15-13 15H64l-13-15z" fill="url(#e)" stroke="#000" stroke-opacity=".4" stroke-width="1.5"/>'
          + text(128, 196, 34, '2026', 4)
          + '<circle cx="51" cy="184" r="3.5" fill="url(#mi)"/><circle cx="205" cy="184" r="3.5" fill="url(#mi)"/>')
medal('aniversario-2026', 'oro', 'violeta', 'sol',
      f'<g fill="#fff" fill-opacity=".08">{rays}</g>' + emboss(beads) + laurel(128, 102, 55) + d20(128, 96, 38) + text(128, 58, 11.5, 'LA CRIPTA', 2.5),
      plaque + spark(152, 70, 9))

for mid, metal, enamel, shape, icon, label in [
    ('nivel-3', 'bronce', 'verde', 'circulo', 'bota', '3'), ('nivel-5', 'plata', 'azul', 'hex', 'espada', '5'),
    ('nivel-10', 'oro', 'rojo', 'oct', 'corona', '10'), ('nivel-12', 'obsid', 'negro', 'sol', 'estrella', '12'),
    ('asociado', 'plata', 'violeta', 'oct', 'llave', ''), ('coleccion-3', 'bronce', 'violeta', 'hex', 'estrella', 'III'),
    ('coleccion-6', 'plata', 'rojo', 'hex', 'estrella', 'VI'), ('coleccion-12', 'oro', 'verde', 'sol', 'estrella', 'XII'),
    ('cronista', 'oro', 'azul', 'circulo', 'libro', ''), ('guia', 'oro', 'verde', 'circulo', 'mano', ''),
    ('campeon', 'oro', 'rojo', 'sol', 'copa', '')]:
    shape_svg = emboss(ICON[icon])
    if label:
        shape_svg = f'<g transform="translate(128 98) scale(.82) translate(-128 -108)">{shape_svg}</g>' + text(128, 166, 22, label, 2)
    medal(mid, metal, enamel, shape, shape_svg)


# ---------- Fondos de placa (900x260) ----------
def plate(pid, c1, c2, c3, metal, art):
    hi, l, mid_, sh, deep = METAL[metal]
    corner = ('<path d="M18 78V30q0-12 12-12h48l-10 10H38q-10 0-10 10v30z"/><path d="M28 28l14 14-14 14-14-14z" transform="translate(6 6)"/>'
              '<circle cx="62" cy="40" r="3"/><circle cx="40" cy="62" r="3"/>')
    corners = ''.join(f'<g transform="{t}">{corner}</g>' for t in ['', 'matrix(-1 0 0 1 900 0)', 'matrix(1 0 0 -1 0 260)', 'matrix(-1 0 0 -1 900 260)'])
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 260" preserveAspectRatio="xMidYMid slice">
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{c1}"/><stop offset=".55" stop-color="{c2}"/><stop offset="1" stop-color="{c3}"/></linearGradient>
<linearGradient id="m" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{hi}"/><stop offset=".3" stop-color="{l}"/><stop offset=".55" stop-color="{mid_}"/><stop offset=".7" stop-color="{l}"/><stop offset="1" stop-color="{sh}"/></linearGradient>
<radialGradient id="glow" cx=".78" cy=".45" r=".5"><stop offset="0" stop-color="{l}" stop-opacity=".38"/><stop offset="1" stop-color="{l}" stop-opacity="0"/></radialGradient>
<linearGradient id="veil" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".55"/><stop offset=".65" stop-color="#000" stop-opacity="0"/></linearGradient></defs>
<rect width="900" height="260" fill="url(#bg)"/><rect width="900" height="260" fill="url(#glow)"/>
{art}
<rect width="900" height="260" fill="url(#veil)"/>
<rect x="8" y="8" width="884" height="244" rx="14" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="9"/>
<rect x="8" y="8" width="884" height="244" rx="14" fill="none" stroke="url(#m)" stroke-width="5"/>
<rect x="17" y="17" width="866" height="226" rx="8" fill="none" stroke="url(#m)" stroke-width="1.2" stroke-opacity=".7"/>
<g fill="url(#m)">{corners}</g>
</svg>'''
    open(f'{OUT_P}/{pid}.svg', 'w', encoding='utf-8').write(svg)


def poly(points, fill, op=1):
    return f'<polygon points="{points}" fill="{fill}" fill-opacity="{op}"/>'


def scatter(n, seed, fn):
    out, x = '', seed
    for _ in range(n):
        x = (x * 1103515245 + 12345) % 2147483648
        a = (x >> 7) % 900
        x = (x * 1103515245 + 12345) % 2147483648
        out += fn(a, (x >> 7) % 260, (x >> 3) % 100 / 100)
    return out


stars = lambda n, seed, col: scatter(n, seed, lambda x, y, k: f'<circle cx="{x}" cy="{y}" r="{.6 + k * 1.6:.1f}" fill="{col}" fill-opacity="{.25 + k * .6:.2f}"/>')
rune_ring = lambda col: (f'<g fill="none" stroke="{col}" stroke-opacity=".35" transform="translate(690 130)"><circle r="108" stroke-width="2"/><circle r="92"/>'
                         f'<polygon points="{pts(0, 0, 92, 3)}"/><polygon points="{pts(0, 0, 92, 3, 90)}"/><circle r="46" stroke-dasharray="3 7" stroke-width="6"/></g>')

plate('cripta', '#1b1236', '#33205f', '#120b24', 'obsid', stars(60, 7, '#cdb8ff') + rune_ring('#b79bff'))
plate('pergamino', '#6d5330', '#8a6b40', '#4a3418', 'bronce',
      scatter(120, 3, lambda x, y, k: f'<ellipse cx="{x}" cy="{y}" rx="{4 + k * 22:.0f}" ry="{2 + k * 9:.0f}" fill="#2a1b08" fill-opacity="{k * .09:.2f}"/>')
      + '<g fill="none" stroke="#2f1d08" stroke-opacity=".4" stroke-width="2" transform="translate(700 130)"><circle r="80"/><circle r="66"/>'
      + f'<polygon points="{pts(0, 0, 100, 4, -90, 16)}"/><polygon points="{pts(0, 0, 62, 4, -45, 12)}"/></g>')
plate('bosque', '#0c2a1c', '#17492f', '#071a11', 'bronce',
      ''.join(poly(f'{x},260 {x + 38},{260 - h} {x + 76},260', '#04140c', o) for x, h, o in [(470, 150, .55), (540, 205, .75), (610, 130, .6), (660, 225, .85), (735, 165, .7), (795, 200, .8), (850, 140, .6)])
      + scatter(34, 11, lambda x, y, k: f'<circle cx="{x}" cy="{y}" r="{1.5 + k * 2:.1f}" fill="#d9ff8a" fill-opacity="{.3 + k * .5:.2f}"/>'))
plate('forja', '#2a0d07', '#63220d', '#160603', 'bronce',
      poly('430,260 560,120 640,190 720,70 800,170 900,100 900,260', '#1a0603', .75)
      + '<path d="M720 70l-18 70 22 40-16 80h30l8-90-18-34z" fill="#ff8a1f" fill-opacity=".85"/>'
      + scatter(90, 5, lambda x, y, k: f'<circle cx="{450 + x // 2}" cy="{y}" r="{.8 + k * 2.4:.1f}" fill="#ffb347" fill-opacity="{.2 + k * .7:.2f}"/>'))
plate('abismo', '#04121f', '#0b2c47', '#01060d', 'plata',
      stars(90, 23, '#bfe6ff') + ''.join(f'<path d="M{900 - i * 12} 260 C {760 - i * 20} {210 - i * 10}, {820 + i * 6} {90 + i * 8}, {620 + i * 26} {40 + i * 20}" fill="none" stroke="#3fb6d9" stroke-opacity="{.45 - i * .07:.2f}" stroke-width="{16 - i * 2}" stroke-linecap="round"/>' for i in range(5)))
plate('aniversario-2026', '#241047', '#4a1f86', '#12072b', 'oro',
      stars(70, 2026, '#ffe7a3')
      + ''.join(poly(f'700,130 {700 + 460 * math.cos(math.radians(a - 4)):.0f},{130 + 460 * math.sin(math.radians(a - 4)):.0f} {700 + 460 * math.cos(math.radians(a + 4)):.0f},{130 + 460 * math.sin(math.radians(a + 4)):.0f}', '#ffd766', .09) for a in range(0, 360, 20))
      + '<text x="700" y="172" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="118" fill="url(#m)" fill-opacity=".34">2026</text>'
      + ''.join(f'<polygon points="{pts(x, y, r, 4, -90, r * .18)}" fill="#fff2bf"/>' for x, y, r in [(560, 60, 14), (840, 70, 9), (600, 205, 8), (825, 200, 15)]))


def gems(col):
    return ''.join(f'<g transform="translate({x} {y})"><polygon points="{pts(0, 0, r, 6)}" fill="{col}" fill-opacity="{o}" stroke="url(#m)" stroke-width="2"/><polygon points="0,{-r} {r * .87:.0f},{-r / 2:.0f} 0,0" fill="#fff" fill-opacity=".3"/></g>'
                   for x, y, r, o in [(700, 130, 62, .55), (795, 75, 26, .7), (610, 195, 22, .6), (815, 185, 34, .5), (598, 70, 14, .7)])


plate('plateado', '#1d232e', '#3b4658', '#11151c', 'plata', stars(50, 31, '#ffffff') + gems('#8fa6c4'))
plate('dorado', '#2e1f04', '#6b4a0c', '#1a1102', 'oro', stars(50, 41, '#ffe9a8') + gems('#e8a91f'))
plate('esmeralda', '#03261c', '#0b5c42', '#01150f', 'oro', stars(60, 51, '#b9ffdc') + gems('#19c98a'))
print(len(os.listdir(OUT_M)), 'medallas,', len(os.listdir(OUT_P)), 'fondos')
