#!/usr/bin/env python3
"""Original painted sprites for the side-scrolling Comet Guard derivation.

Deterministic. No third-party bitmaps. Output is Apache-2.0, same as the game.
Draws at 2x and downscales with Lanczos so edges are not a pixel grid.
"""

from __future__ import annotations

import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1] / "assets"
SEED = 4178


def rng(seed: int) -> np.random.RandomState:
    return np.random.RandomState(seed)


def smooth_noise(h: int, w: int, grid: int, seed: int) -> np.ndarray:
    g = rng(seed).rand(h // grid + 3, w // grid + 3).astype(np.float32)
    ys = np.linspace(0, g.shape[0] - 1.001, h)
    xs = np.linspace(0, g.shape[1] - 1.001, w)
    y0 = np.floor(ys).astype(np.int32)
    x0 = np.floor(xs).astype(np.int32)
    fy = (ys - y0).astype(np.float32)
    fx = (xs - x0).astype(np.float32)
    fy = fy * fy * (3 - 2 * fy)
    fx = fx * fx * (3 - 2 * fx)
    y1 = y0 + 1
    x1 = x0 + 1
    g00 = g[y0][:, x0]
    g01 = g[y0][:, x1]
    g10 = g[y1][:, x0]
    g11 = g[y1][:, x1]
    top = g00 * (1 - fx) + g01 * fx
    bot = g10 * (1 - fx) + g11 * fx
    return top * (1 - fy)[:, None] + bot * fy[:, None]


def fbm(h: int, w: int, seed: int, octaves: int = 5) -> np.ndarray:
    acc = np.zeros((h, w), np.float32)
    amp = 1.0
    total = 0.0
    grid = 96
    for i in range(octaves):
        acc += amp * smooth_noise(h, w, max(2, grid), seed + i * 17)
        total += amp
        amp *= 0.5
        grid //= 2
    return acc / total


def shade_mask(mask: np.ndarray, base, light, dark, seed: int = 1) -> np.ndarray:
    """Lambert shading from a blurred silhouette. mask is float 0..1."""
    im = Image.fromarray((np.clip(mask, 0, 1) * 255).astype(np.uint8), "L")
    blur = np.asarray(im.filter(ImageFilter.GaussianBlur(5))).astype(np.float32) / 255.0
    gy, gx = np.gradient(blur)
    nx, ny, nz = -gx, -gy, np.full_like(gx, 0.55)
    norm = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-5
    nx, ny, nz = nx / norm, ny / norm, nz / norm
    lx, ly, lz = -0.35, -0.72, 0.6
    ln = math.sqrt(lx * lx + ly * ly + lz * lz)
    lambert = np.clip((nx * lx + ny * ly + nz * lz) / ln, 0, 1)
    grain = fbm(mask.shape[0], mask.shape[1], seed, 4)
    t = np.clip(lambert * 0.85 + grain * 0.22, 0, 1)
    base = np.array(base, np.float32)
    light = np.array(light, np.float32)
    dark = np.array(dark, np.float32)
    col = dark * (1 - t)[..., None] + light * t[..., None]
    col = col * 0.82 + base * 0.18
    # rim light along the upper-left edge
    rim = np.clip((blur - np.roll(blur, 2, 0)) * 4.0, 0, 1)
    col += rim[..., None] * np.array([40, 48, 42], np.float32)
    rgb = np.clip(col, 0, 255).astype(np.uint8)
    alpha = (np.clip(mask, 0, 1) * 255).astype(np.uint8)
    out = np.dstack([rgb, alpha])
    return out


def downscale(img: Image.Image, w: int, h: int) -> Image.Image:
    return img.resize((w, h), Image.Resampling.LANCZOS)


def crop_alpha(img: Image.Image, pad: int = 4) -> Image.Image:
    arr = np.asarray(img)
    alpha = arr[..., 3]
    ys, xs = np.where(alpha > 8)
    if len(xs) == 0:
        return img
    x0, x1 = max(0, xs.min() - pad), min(img.width, xs.max() + pad + 1)
    y0, y1 = max(0, ys.min() - pad), min(img.height, ys.max() + pad + 1)
    return img.crop((x0, y0, x1, y1))


def save(img: Image.Image, name: str) -> None:
    path = ROOT / name
    img.save(path, "PNG", optimize=True)
    print(f"{name} {img.size} {path.stat().st_size}")


def make_nebula() -> None:
    w, h = 1600, 900
    y = np.linspace(0, 1, h)[:, None]
    x = np.linspace(0, 1, w)[None, :]
    sky = np.zeros((h, w, 3), np.float32)
    top = np.array([6, 10, 24], np.float32)
    mid = np.array([14, 32, 58], np.float32)
    hor = np.array([28, 46, 62], np.float32)
    y3 = y[..., None]
    sky += top * (1 - y3) + mid * np.clip(1 - np.abs(y3 - 0.55) * 1.4, 0, 1) + hor * np.clip((y3 - 0.62) * 2.2, 0, 1)
    clouds = [
        (0.22, 0.30, 0.28, (36, 110, 128), 0.55),
        (0.72, 0.24, 0.34, (92, 48, 86), 0.40),
        (0.55, 0.48, 0.40, (18, 70, 96), 0.50),
        (0.40, 0.70, 0.46, (120, 78, 42), 0.22),
        (0.86, 0.62, 0.30, (40, 78, 110), 0.35),
    ]
    for cx, cy, rad, col, amp in clouds:
        d = np.sqrt(((x - cx) / rad) ** 2 + ((y - cy) / (rad * 0.72)) ** 2)
        fall = np.clip(1 - d, 0, 1) ** 1.6
        sky += fall[..., None] * np.array(col, np.float32) * amp
    n = fbm(h, w, SEED + 3, 5)
    sky += (n - 0.5)[..., None] * np.array([18, 22, 28], np.float32)
    # planet, low right, side-view horizon body
    # stars, irregular, soft
    star_r = rng(SEED + 9)
    yy = star_r.randint(0, int(h * 0.72), 180)
    xx = star_r.randint(0, w, 180)
    mag = star_r.rand(180)
    img = np.clip(sky, 0, 255).astype(np.uint8)
    pil = Image.fromarray(img, "RGB").convert("RGBA")
    glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    for i in range(180):
        if mag[i] > 0.92:
            r = 7
            gd.ellipse((xx[i] - r, yy[i] - r, xx[i] + r, yy[i] + r), fill=(220, 230, 255, 28))
        r = 1 if mag[i] < 0.8 else 2
        col = (230, 236, 245, int(140 + mag[i] * 100))
        gd.ellipse((xx[i] - r, yy[i] - r, xx[i] + r, yy[i] + r), fill=col)
    pil = Image.alpha_composite(pil, glow.filter(ImageFilter.GaussianBlur(0.6)))
    save(pil.convert("RGB"), "nebula.png")


def make_ridge() -> None:
    w, h = 1800, 520
    mask = np.zeros((h, w), np.float32)
    xs = np.arange(w)
    crest = (
        h * 0.62
        + np.sin(xs * 0.004) * 28
        + np.sin(xs * 0.011 + 1.2) * 16
        + np.sin(xs * 0.002 + 0.4) * 40
    )
    # a few mesa bumps
    for cx, width, height in ((240, 180, 90), (640, 260, 120), (1080, 220, 80), (1460, 300, 140)):
        crest -= np.clip(1 - np.abs(xs - cx) / width, 0, 1) ** 1.3 * height
    yy = np.arange(h)[:, None]
    mask[yy >= crest] = 1
    # soften crest
    soft = np.asarray(
        Image.fromarray((mask * 255).astype(np.uint8), "L").filter(ImageFilter.GaussianBlur(1.2))
    ).astype(np.float32) / 255.0
    painted = shade_mask(soft, (70, 96, 112), (150, 170, 176), (28, 40, 52), SEED + 11)
    # atmospheric fade toward the top of the shape
    fade = np.clip((yy - 80) / (h * 0.55), 0, 1)
    painted[..., 3] = (painted[..., 3].astype(np.float32) * fade).astype(np.uint8)
    # push color toward haze
    haze = painted[..., :3].astype(np.float32)
    haze = haze * 0.75 + np.array([120, 150, 168], np.float32) * 0.25
    painted[..., :3] = np.clip(haze, 0, 255).astype(np.uint8)
    save(Image.fromarray(painted, "RGBA"), "ridge.png")


def make_terrain() -> None:
    w, h = 1800, 420
    xs = np.arange(w)
    crest = (
        78
        + np.sin(xs * 0.02) * 6
        + np.sin(xs * 0.007 + 0.8) * 10
        + np.sin(xs * 0.041) * 3
    ).astype(np.float32)
    yy = np.arange(h)[:, None]
    mask = np.clip((yy - crest) / 10.0, 0, 1)
    mask = np.where(yy > crest + 8, 1.0, mask)
    painted = shade_mask(mask, (92, 78, 64), (168, 142, 110), (32, 28, 34), SEED + 21)
    arr = painted.astype(np.float32)
    depth = np.clip((yy - crest) / h, 0, 1)
    # strata bands
    band = (np.sin(depth * 18 + np.sin(xs * 0.01) * 0.6) > 0.35) & (mask > 0.8)
    arr[..., 0] = np.where(band, arr[..., 0] * 0.72 + 90, arr[..., 0])
    arr[..., 1] = np.where(band, arr[..., 1] * 0.7 + 48, arr[..., 1])
    arr[..., 2] = np.where(band, arr[..., 2] * 0.68 + 36, arr[..., 2])
    # rim light on the walking surface
    rim = (yy > crest) & (yy < crest + 7)
    arr[..., 0] = np.where(rim, 196, arr[..., 0])
    arr[..., 1] = np.where(rim, 168, arr[..., 1])
    arr[..., 2] = np.where(rim, 120, arr[..., 2])
    # pebbles
    pebble = rng(SEED + 22)
    rgb = np.clip(arr[..., :3], 0, 255).astype(np.uint8)
    alpha = arr[..., 3].astype(np.uint8)
    img = Image.fromarray(np.dstack([rgb, alpha]), "RGBA")
    draw = ImageDraw.Draw(img, "RGBA")
    for i in range(70):
        px = int(pebble.randint(0, w))
        py = int(crest[min(px, w - 1)] + pebble.randint(18, h - 20))
        rad = int(pebble.randint(3, 8))
        shade = int(pebble.randint(40, 90))
        draw.ellipse((px - rad, py - rad // 2, px + rad, py + rad // 2), fill=(shade + 30, shade + 16, shade, 180))
    save(img, "terrain.png")


def polygon_mask(size, polygons, ellipses=()) -> np.ndarray:
    im = Image.new("L", size, 0)
    d = ImageDraw.Draw(im)
    for poly in polygons:
        d.polygon(poly, fill=255)
    for e in ellipses:
        d.ellipse(e, fill=255)
    return np.asarray(im).astype(np.float32) / 255.0


def make_ship() -> None:
    W, H = 1100, 460
    hull = [
        (150, 230), (190, 275), (360, 305), (620, 300), (860, 270),
        (1020, 232), (960, 205), (780, 188), (600, 150), (470, 142),
        (360, 168), (250, 196), (160, 214),
    ]
    upper = [(430, 168), (520, 62), (690, 128), (600, 176), (500, 170)]
    lower = [(470, 292), (590, 410), (760, 318), (640, 286)]
    gun = [(900, 236), (1084, 228), (1084, 246), (900, 252)]
    mask = polygon_mask((W, H), [hull, upper, lower, gun], ellipses=[(90, 196, 210, 286)])
    painted = shade_mask(mask, (150, 176, 178), (236, 246, 242), (28, 58, 72), SEED + 31)
    img = Image.fromarray(painted, "RGBA")
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(overlay, "RGBA")
    # cockpit glass
    canopy = [(560, 168), (700, 176), (760, 205), (640, 214), (540, 198)]
    d.polygon(canopy, fill=(120, 210, 214, 150))
    d.line([(580, 176), (720, 198)], fill=(230, 255, 250, 160), width=4)
    # panel lines
    d.line([(240, 230), (860, 246)], fill=(10, 24, 32, 90), width=3)
    d.line([(400, 200), (430, 290)], fill=(10, 24, 32, 80), width=2)
    d.line([(620, 170), (660, 300)], fill=(10, 24, 32, 80), width=2)
    # accent stripe
    d.line([(300, 248), (880, 262)], fill=(196, 92, 54, 200), width=6)
    # nose light
    d.ellipse((990, 220, 1016, 246), fill=(190, 255, 236, 230))
    # wing edge lights
    d.ellipse((560, 78, 578, 96), fill=(255, 214, 140, 220))
    d.ellipse((620, 388, 640, 406), fill=(255, 150, 110, 200))
    # engine interior
    d.ellipse((108, 214, 176, 270), fill=(255, 150, 70, 230))
    d.ellipse((124, 226, 160, 258), fill=(255, 236, 200, 240))
    img = Image.alpha_composite(img, overlay)
    # engine glow baked behind the nozzle, still inside the sprite bounds
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow, "RGBA")
    gd.ellipse((20, 200, 140, 290), fill=(255, 140, 60, 90))
    img = Image.alpha_composite(glow.filter(ImageFilter.GaussianBlur(8)), img)
    img = crop_alpha(downscale(img, 550, 230), 2)
    save(img, "ship.png")


def make_comet() -> None:
    S = 840
    ys, xs = np.mgrid[0:S, 0:S]
    cx = cy = (S - 1) / 2
    dx = (xs - cx) / (S * 0.46)
    dy = (ys - cy) / (S * 0.46)
    ang = np.arctan2(dy, dx)
    dist = np.sqrt(dx * dx + dy * dy)
    radius = (
        0.80
        + 0.11 * np.sin(ang * 2 + 0.4)
        + 0.07 * np.sin(ang * 3 + 1.7)
        + 0.045 * np.sin(ang * 5 + 2.4)
        + 0.03 * np.sin(ang * 8 + 0.6)
    )
    mask = np.clip((radius - dist) / 0.04, 0, 1)
    n = fbm(S, S, SEED + 41, 5)
    n2 = fbm(S, S, SEED + 48, 4)
    painted = shade_mask(mask, (90, 52, 40), (120, 78, 64), (28, 18, 20), SEED + 42)
    col = painted[..., :3].astype(np.float32)
    body = mask > 0.5
    crust = body & (n < 0.55)
    col[crust] = col[crust] * 0.55 + np.array([42, 32, 34], np.float32)
    molten = body & (n > 0.68)
    heat = np.clip((n - 0.68) / 0.32, 0, 1)
    lava = np.array([255, 150, 40], np.float32) * heat[..., None] + np.array([180, 50, 16], np.float32) * (1 - heat[..., None])
    col[molten] = col[molten] * 0.25 + lava[molten] * 0.85
    cracks = body & (n2 > 0.60) & (n2 < 0.66)
    col[cracks] = np.array([255, 220, 120], np.float32)
    core = body & (dist < 0.28) & (n > 0.5)
    col[core] = col[core] * 0.4 + np.array([255, 186, 80], np.float32)
    painted[..., :3] = np.clip(col, 0, 255).astype(np.uint8)
    img = Image.fromarray(painted, "RGBA")
    # craters clipped to the rock
    crater = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    cd = ImageDraw.Draw(crater, "RGBA")
    cr = rng(SEED + 44)
    for i in range(9):
        ang_i = cr.rand() * math.tau
        rad = cr.uniform(0.05, 0.32) * S * 0.46
        px = int(cx + math.cos(ang_i) * rad)
        py = int(cy + math.sin(ang_i) * rad * 0.9)
        rw = int(cr.randint(16, 42))
        rh = int(rw * cr.uniform(0.72, 1.05))
        cd.ellipse((px - rw, py - rh, px + rw, py + rh), fill=(20, 12, 12, 110))
        cd.arc((px - rw, py - rh, px + rw, py + rh), 200, 40, fill=(180, 120, 80, 140), width=3)
    img = Image.alpha_composite(img, crater)
    # keep craters inside the silhouette
    arr = np.array(img)
    arr[..., 3] = np.minimum(arr[..., 3], (mask * 255).astype(np.uint8))
    img = crop_alpha(downscale(Image.fromarray(arr, "RGBA"), 420, 420), 2)
    save(img, "comet.png")


def make_station() -> None:
    W, H = 1280, 1040
    # plinth
    plinth = [(180, 820), (1080, 820), (1140, 960), (120, 960)]
    # main horizontal habitat
    hab = [(220, 560), (980, 560), (1020, 700), (180, 700)]
    # upper block
    upper = [(340, 390), (860, 390), (900, 570), (300, 570)]
    # dome
    # drawn as ellipse in the mask
    mast = [(760, 160), (800, 160), (800, 400), (760, 400)]
    dish_arm = [(800, 230), (980, 180), (990, 200), (810, 252)]
    strut = [(120, 760), (220, 700), (240, 730), (150, 800)]
    mask = polygon_mask(
        (W, H),
        [plinth, hab, upper, mast, dish_arm, strut],
        ellipses=[(430, 230, 790, 470), (860, 140, 1040, 280)],
    )
    # cut a small notch so the silhouette is not a stack of boxes: antenna balls already, add pipe
    pipe = polygon_mask((W, H), [[(500, 700), (540, 700), (540, 820), (500, 820)], [(700, 700), (734, 700), (734, 830), (700, 830)]])
    mask = np.clip(mask + pipe, 0, 1)
    painted = shade_mask(mask, (168, 186, 188), (236, 244, 240), (40, 70, 84), SEED + 51)
    img = Image.fromarray(painted, "RGBA")
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov, "RGBA")
    # glass dome highlight
    d.pieslice((450, 248, 770, 460), 200, 340, fill=(150, 220, 214, 70))
    d.arc((450, 248, 770, 460), 200, 340, fill=(210, 255, 245, 180), width=6)
    # windows along the habitat
    for i, x in enumerate(range(280, 960, 70)):
        lit = (255, 196, 120, 230) if i % 3 else (120, 210, 200, 220)
        d.rounded_rectangle((x, 600, x + 36, 648), radius=6, fill=lit)
        d.rounded_rectangle((x + 4, 606, x + 18, 622), radius=3, fill=(255, 255, 240, 140))
    # upper windows
    for x in range(400, 820, 64):
        d.rounded_rectangle((x, 450, x + 28, 500), radius=5, fill=(255, 206, 140, 210))
    # doorway
    d.rounded_rectangle((560, 640, 640, 700), radius=8, fill=(255, 170, 80, 230))
    d.polygon([(580, 660), (620, 660), (600, 688)], fill=(255, 236, 190, 180))
    # panels
    d.rectangle((250, 580, 960, 584), fill=(20, 40, 48, 100))
    d.rectangle((360, 420, 840, 424), fill=(20, 40, 48, 90))
    # dish face
    d.ellipse((880, 156, 1024, 268), outline=(230, 240, 236, 200), width=6)
    d.ellipse((930, 190, 970, 230), fill=(255, 196, 120, 230))
    # mast lamp
    d.ellipse((768, 140, 796, 168), fill=(255, 120, 90, 240))
    # copper trim
    d.line([(220, 560), (980, 560)], fill=(176, 120, 72, 200), width=6)
    # rocks at the base so the pad is not a plain slab
    rock = rng(SEED + 52)
    for i in range(8):
        x = int(rock.randint(160, 1080))
        rw = int(rock.randint(24, 60))
        rh = int(rock.randint(16, 36))
        d.ellipse((x, 900 - rh, x + rw, 940), fill=(70 + i * 4, 64, 60, 230))
        d.arc((x, 900 - rh, x + rw, 940), 200, 20, fill=(160, 140, 120, 160), width=2)
    img = Image.alpha_composite(img, ov)
    img = crop_alpha(downscale(img, 640, 520), 2)
    save(img, "station.png")


def make_bolt() -> None:
    w, h = 360, 140
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    # soft halo
    d.polygon([(20, 70), (250, 28), (340, 70), (250, 112)], fill=(80, 220, 210, 70))
    d.polygon([(40, 70), (250, 46), (330, 70), (250, 94)], fill=(170, 255, 245, 200))
    d.polygon([(70, 70), (250, 58), (300, 70), (250, 82)], fill=(245, 255, 252, 240))
    img = img.filter(ImageFilter.GaussianBlur(0.8))
    # redraw a crisp core on top
    sharp = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sharp, "RGBA")
    sd.polygon([(80, 70), (260, 60), (332, 70), (260, 80)], fill=(255, 255, 255, 235))
    img = Image.alpha_composite(img, sharp)
    save(crop_alpha(downscale(img, 180, 70), 1), "bolt.png")


def make_orb() -> None:
    S = 280
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    c = S // 2
    d.ellipse((18, 18, S - 18, S - 18), fill=(255, 140, 60, 40))
    d.ellipse((46, 46, S - 46, S - 46), fill=(255, 120, 50, 90))
    # inner filaments so this is not a flat disc
    for i, ang in enumerate(range(0, 360, 28)):
        rad = math.radians(ang)
        x2 = c + math.cos(rad) * 78
        y2 = c + math.sin(rad) * 78
        x3 = c + math.cos(rad + 0.8) * 30
        y3 = c + math.sin(rad + 0.8) * 30
        d.line([(c, c), (x2, y2)], fill=(255, 220, 140, 150), width=3)
        d.line([(x3, y3), (x2, y2)], fill=(255, 250, 220, 90), width=2)
    d.ellipse((c - 28, c - 28, c + 28, c + 28), fill=(255, 244, 210, 230))
    d.ellipse((c - 12, c - 16, c + 10, c + 4), fill=(255, 255, 255, 200))
    img = img.filter(ImageFilter.GaussianBlur(0.7))
    core = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    cd = ImageDraw.Draw(core, "RGBA")
    cd.polygon([(c, c - 22), (c + 16, c), (c, c + 22), (c - 16, c)], fill=(255, 250, 230, 220))
    img = Image.alpha_composite(img, core)
    save(crop_alpha(downscale(img, 140, 140), 1), "orb.png")


def main() -> None:
    ROOT.mkdir(parents=True, exist_ok=True)
    make_nebula()
    make_ridge()
    make_terrain()
    make_ship()
    make_comet()
    make_station()
    make_bolt()
    make_orb()


if __name__ == "__main__":
    main()
