"""Icônes Sport-Suivi, 3 pistes (Léa, MAEL-474, 25 décembre 2026).

Génère pour chaque piste : icone.svg (plein bord, sans coins arrondis), icone-maskable.svg (sujet dans le
cercle central de 80 %), favicon.svg (32 px, simplifiée). Texte converti en tracés depuis Barlow Condensed Bold
(OFL, Google Fonts / @fontsource/barlow-condensed).

Usage : python generer.py <barlow-condensed-700.woff2|ttf>   (fontTools et brotli requis)
La trame reprend la fonction trame() de commun.js : rangées décalées, rayon qui décroît avec la distance,
bord irrégulier donné par deux sinus. Aucun hasard : le fichier se régénère à l'identique.
"""
import math
import sys
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

TAILLE = 512
ROUGE = "#d42219"
FOND = "#120f0e"
BLANC = "#ffffff"
ICI = Path(__file__).parent


def svg(contenu: str) -> str:
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {TAILLE} {TAILLE}" width="{TAILLE}" height="{TAILLE}">'
            f'<rect width="{TAILLE}" height="{TAILLE}" fill="{FOND}"/>{contenu}</svg>\n')


def rond(x: float, y: float, r: float, couleur: str = ROUGE) -> str:
    return f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}" fill="{couleur}"/>'


def vague(x: float, y: float) -> float:
    """Irrégularité du bord de la trame (mêmes fréquences que commun.js, rapportées à 512 px)."""
    k = 390 / TAILLE
    return 1 + .32 * math.sin(x * k * .021 + 1.1) + .2 * math.sin(x * k * .053 + y * k * .03)


def trame_bas(y0: float, portee: float, pas: float, r_max: float, x_min=0.0, x_max=TAILLE, y_max=TAILLE, decalage=0.0) -> str:
    """Points rouges sous une limite horizontale y0, qui rétrécissent en descendant."""
    out = []
    j, y = 0, y0 + pas * .42
    while y < y_max:
        x = (j % 2) * pas / 2 + decalage
        while x < TAILLE + pas:
            if x_min - pas / 2 <= x <= x_max + pas / 2:
                r = r_max * (1 - (y - y0) / (portee * vague(x, y)))
                if r > 1.2:
                    out.append(rond(x, y, min(r, r_max)))
            x += pas
        j, y = j + 1, y + pas * .5
    return "".join(out)


class Lettre:
    def __init__(self, police: Path):
        self.f = TTFont(police)
        self.gs = self.f.getGlyphSet()
        self.cmap = self.f.getBestCmap()

    def trace(self, car: str, centre_x: float, centre_y: float, hauteur: float, couleur: str) -> str:
        """Glyphe en tracé, centré sur son cadre réel (dépassements compris), hauteur en px."""
        g = self.gs[self.cmap[ord(car)]]
        b = BoundsPen(self.gs); g.draw(b)
        x0, y0, x1, y1 = b.bounds
        s = hauteur / (y1 - y0)
        tx = centre_x - (x0 + x1) / 2 * s
        ty = centre_y + (y0 + y1) / 2 * s
        pen = SVGPathPen(self.gs, ntos=lambda v: f"{v:.1f}")
        g.draw(TransformPen(pen, (s, 0, 0, -s, tx, ty)))
        return f'<path fill="{couleur}" d="{pen.getCommands()}"/>'


# ── Piste A : le S de la marque sur l'aplat qui se dissout (l'en-tête et le lancement de l'app) ──
def piste_a(lettre: Lettre, echelle: float) -> str:
    y0 = 256 + (300 - 256) * echelle          # fin de l'aplat
    aplat = f'<rect width="{TAILLE}" height="{y0:.1f}" fill="{ROUGE}"/>'
    points = trame_bas(y0, 170 * echelle, 40, 29)
    return aplat + points + lettre.trace("S", 256, 252, 352 * echelle, BLANC)


def favicon_a(lettre: Lettre) -> str:
    aplat = f'<rect width="{TAILLE}" height="300" fill="{ROUGE}"/>'
    points = "".join(rond(x, 350, 34) for x in (32, 160, 288, 416)) + "".join(rond(x, 420, 18) for x in (96, 224, 352, 480))
    return aplat + points + lettre.trace("S", 256, 256, 420, BLANC)


# ── Piste B : un disque rouge dont le bord se dissout en points (la trame en rond, comme un disque de fonte vu de face) ──
def piste_b(echelle: float) -> str:
    c, r0, portee, pas, r_max = 256, 150 * echelle, 92 * echelle, 40 * echelle, 20 * echelle
    out = [rond(c, c, r0)]
    j, y = 0, 0.0
    while y < TAILLE:
        x = (j % 2) * pas / 2
        while x < TAILLE:
            d = math.hypot(x - c, y - c)
            if d > r0 - pas * .3:
                a = math.atan2(y - c, x - c)
                irr = 1 + .26 * math.sin(a * 3 + .7) + .14 * math.sin(a * 7 + 2.1)
                r = r_max * (1 - (d - r0) / (portee * irr))
                if r > 1.2:
                    out.append(rond(x, y, min(r, r_max)))
            x += pas
        j, y = j + 1, y + pas * math.sqrt(3) / 2
    return "".join(out)


def favicon_b() -> str:
    out = [rond(256, 256, 150)]
    for i in range(12):
        a = i * math.pi / 6 + .26
        out.append(rond(256 + 205 * math.cos(a), 256 + 205 * math.sin(a), 26 if i % 2 else 19))
    return "".join(out)


# ── Piste C : trois marches qui montent (série progressive), le bas se dissout en points ──
def piste_c(echelle: float) -> str:
    """Escalier plein posé sur une base ; sous la base, la trame se dissout sur toute la largeur de l'escalier."""
    k = lambda v: 256 + (v - 256) * echelle
    gauche, droite, base = k(96), k(416), k(300)
    larg = (droite - gauche) / 3
    hauts = [k(220), k(150), k(80)]
    # Un seul tracé pour l'escalier : pas de joint entre les marches au rendu.
    d = f"M{gauche:.1f} {base:.1f}V{hauts[0]:.1f}"
    for i, h in enumerate(hauts):
        d += f"H{gauche + i * larg:.1f}V{h:.1f}" if i else ""
    d += f"H{droite:.1f}V{base:.1f}Z"
    out = [f'<path fill="{ROUGE}" d="{d}"/>']
    out.append(trame_bas(base, 150 * echelle, 38 * echelle, 19 * echelle, gauche + 10 * echelle, droite - 10 * echelle))
    return "".join(out)


def favicon_c() -> str:
    hauts, larg, gauche = [300, 186, 72], 150, 31
    d = f"M{gauche} 400V{hauts[0]}" + "".join(f"H{gauche + i * larg}V{h}" for i, h in enumerate(hauts) if i) + f"H{gauche + 3 * larg}V400Z"
    out = [f'<path fill="{ROUGE}" d="{d}"/>']
    out += [rond(x, 450, 24) for x in (62, 156, 250, 344, 438)]
    return "".join(out)


# ── Haltère (demande de Maël, 25 déc.) : dessin maison, vue de côté, disques coupés droit comme les
#    pictogrammes de l'app ; deux disques par côté (grand dedans, petit dehors), barre épaisse pour tenir à 32 px. ──
def haltere(cx: float, cy: float, longueur: float, angle: float, couleur: str = BLANC, barre: float = .11) -> str:
    L = longueur
    h_grand, l_grand = .52 * L, .15 * L
    h_petit, l_petit = .36 * L, .11 * L
    e = barre * L                                       # épaisseur de la barre
    x_grand = .5 * L - l_petit - l_grand                # bord intérieur du grand disque
    r = .025 * L
    rect = lambda x, y, w, h: f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{r:.1f}"/>'
    formes = [rect(-x_grand - 3, -e / 2, 2 * x_grand + 6, e)]  # chevauchements de 3 px : aucun joint au rendu
    for sgn in (-1, 1):
        g = x_grand if sgn > 0 else -x_grand - l_grand
        p = x_grand + l_grand - 3 if sgn > 0 else -x_grand - l_grand - l_petit + 3
        formes += [rect(g, -h_grand / 2, l_grand, h_grand), rect(p, -h_petit / 2, l_petit, h_petit)]
    return f'<g fill="{couleur}" transform="translate({cx:.1f} {cy:.1f}) rotate({angle})">{"".join(formes)}</g>'


ANGLE = -32


def piste_a2(echelle: float) -> str:
    y0 = 256 + (300 - 256) * echelle
    aplat = f'<rect width="{TAILLE}" height="{y0:.1f}" fill="{ROUGE}"/>'
    return aplat + trame_bas(y0, 170 * echelle, 40, 29) + haltere(256, 250, 360 * echelle, ANGLE)


def favicon_a2() -> str:
    aplat = f'<rect width="{TAILLE}" height="300" fill="{ROUGE}"/>'
    points = "".join(rond(x, 350, 34) for x in (32, 160, 288, 416)) + "".join(rond(x, 420, 18) for x in (96, 224, 352, 480))
    return aplat + points + haltere(256, 250, 430, ANGLE, barre=.13)


def piste_b2(echelle: float) -> str:
    return piste_b(echelle) + haltere(256, 256, 300 * echelle, ANGLE)


def favicon_b2() -> str:
    return favicon_b() + haltere(256, 256, 330, ANGLE, barre=.13)


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit("usage : python generer.py <barlow-condensed-700.woff2>")
    lettre = Lettre(Path(sys.argv[1]))
    pistes = {
        "a-s-trame": (piste_a(lettre, 1), piste_a(lettre, .86), favicon_a(lettre)),
        "b-disque": (piste_b(1), piste_b(.84), favicon_b()),
        "c-marches": (piste_c(1), piste_c(.82), favicon_c()),
        "a2-haltere-trame": (piste_a2(1), piste_a2(.86), favicon_a2()),
        "b2-haltere-disque": (piste_b2(1), piste_b2(.86), favicon_b2()),
    }
    for nom, (plein, maskable, favicon) in pistes.items():
        d = ICI / nom
        d.mkdir(exist_ok=True)
        (d / "icone.svg").write_text(svg(plein))
        (d / "icone-maskable.svg").write_text(svg(maskable))
        (d / "favicon.svg").write_text(svg(favicon))
        print(nom, "ok")


if __name__ == "__main__":
    main()
