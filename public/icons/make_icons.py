"""Generate the LIFE OS app icons.

The mark is the product's own geometry: a navy tile, a white "L" built from
two bars, and the completion-green dot. No font is involved, so the icons
render identically everywhere.

Run: python3 make_icons.py
"""

from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent
NAVY = (16, 28, 46, 255)
WHITE = (232, 237, 245, 255)
GREEN = (21, 128, 61, 255)


def tile(size: int, maskable: bool) -> Image.Image:
    """A full-bleed navy tile. Maskable icons keep the mark inside the safe
    zone (the middle 80%), because Android crops the edges to a circle."""
    img = Image.new("RGBA", (size, size), NAVY)
    draw = ImageDraw.Draw(img)

    inset = size * (0.30 if maskable else 0.22)
    span = size - inset * 2

    bar = span * 0.20
    # vertical bar of the L
    draw.rounded_rectangle(
        [inset, inset, inset + bar, inset + span],
        radius=bar * 0.28,
        fill=WHITE,
    )
    # foot of the L
    draw.rounded_rectangle(
        [inset, inset + span - bar, inset + span * 0.72, inset + span],
        radius=bar * 0.28,
        fill=WHITE,
    )
    # completion dot, top right of the mark
    dot = span * 0.20
    cx = inset + span - dot * 0.5
    cy = inset + dot * 0.5
    draw.ellipse([cx - dot / 2, cy - dot / 2, cx + dot / 2, cy + dot / 2], fill=GREEN)
    return img


def rounded(img: Image.Image) -> Image.Image:
    """Round the corners for the non-maskable icons (iOS applies its own mask,
    but Android and the browser tab want a soft square)."""
    size = img.size[0]
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, size - 1, size - 1], radius=size * 0.22, fill=255)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(img, (0, 0), mask)
    return out


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    rounded(tile(512, False)).save(OUT / "icon-512.png")
    rounded(tile(192, False)).save(OUT / "icon-192.png")
    tile(512, True).save(OUT / "icon-maskable-512.png")
    # iOS takes the apple-touch-icon as-is and applies its own squircle mask,
    # so it must be a full square with no transparency.
    flat = Image.new("RGB", (180, 180), NAVY)
    flat.paste(tile(180, False), (0, 0), tile(180, False))
    flat.save(OUT / "apple-touch-icon.png")
    # The browser-tab icon replaces the framework default.
    icon_dir = OUT.parent.parent / "src" / "app"
    rounded(tile(64, False)).save(icon_dir / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    print("wrote", sorted(p.name for p in OUT.glob("*.png")), "+ favicon.ico")


if __name__ == "__main__":
    main()
