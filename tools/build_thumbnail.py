import base64
import io
import os
import shutil
import subprocess
import tempfile
from pathlib import Path
from PIL import Image

MOD_DIR = Path(__file__).resolve().parent.parent
OUT_PATH = MOD_DIR / "thumbnail.png"
LOGO_PATH = Path(r"D:\Bot\Vic3\vic3database\site\assets\brand\vicdata-icon-compact.svg")

GAME_ROOT = Path(r"D:\SteamLibrary\steamapps\common\Victoria 3\game")
GFX_DIR = GAME_ROOT / r"gfx\interface"
FONTS_DIR = GAME_ROOT / "fonts"
WIN_FONTS = Path(r"C:\Windows\Fonts")

# 16:9 native canvas (1280x720) with pure composition inside centered 1:1 safe zone (720x720, x in [280, 1000])
WIDTH = 1280
HEIGHT = 720
MAX_BYTES = 950 * 1024  # Strictly < 1 MB (Steam Workshop thumbnail limit)


def find_browser() -> str:
    candidates = [
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    ]
    for path in candidates:
        if os.path.exists(path):
            return path
    raise FileNotFoundError("No Chromium/Edge executable found for headless HTML rendering.")


def file_uri(p: Path) -> str:
    return p.resolve().as_uri()


def dds_to_data_uri(src_rel: str) -> str:
    src = GFX_DIR / src_rel
    if not src.exists():
        raise FileNotFoundError(f"Missing vanilla DDS asset: {src}")
    im = Image.open(src).convert("RGBA")
    buf = io.BytesIO()
    im.save(buf, format="PNG")
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/png;base64,{b64}"


def svg_to_data_uri(src: Path) -> str:
    if not src.exists():
        raise FileNotFoundError(f"Missing SVG asset: {src}")
    b64 = base64.b64encode(src.read_bytes()).decode("ascii")
    return f"data:image/svg+xml;base64,{b64}"


def try_font_uri(p: Path) -> str:
    try:
        if p.exists():
            return file_uri(p)
    except Exception:
        pass
    return ""


def prepare_assets() -> dict:
    assets = {}
    assets["brand_logo"] = svg_to_data_uri(LOGO_PATH)

    dds_map = {
        "ic_buff": r"icons\topbar\authority_icon.dds",
        "ic_law": r"icons\law_icons\isolationism.dds",
        "ic_tech": r"icons\invention_icons\mass_communication.dds",
        "ic_static_neg": r"icons\timed_modifier_icons\modifier_flag_negative.dds",
    }
    for key, rel in dds_map.items():
        assets[key] = dds_to_data_uri(rel)

    assets["f_zh_heavy"] = try_font_uri(WIN_FONTS / "SourceHanSerifSC-Heavy.otf") or try_font_uri(WIN_FONTS / "STZHONGS.TTF")
    assets["f_zh_bold"] = try_font_uri(WIN_FONTS / "SourceHanSerifSC-Bold.otf") or try_font_uri(WIN_FONTS / "STZHONGS.TTF")
    assets["f_zh_semibold"] = try_font_uri(WIN_FONTS / "SourceHanSerifSC-SemiBold.otf") or try_font_uri(WIN_FONTS / "STZHONGS.TTF")
    assets["f_zh_med"] = try_font_uri(WIN_FONTS / "SourceHanSerifSC-Medium.otf") or try_font_uri(WIN_FONTS / "STZHONGS.TTF")
    assets["f_playfair_bold"] = try_font_uri(FONTS_DIR / r"PlayfairDisplay\PlayfairDisplay-Bold.ttf") or try_font_uri(WIN_FONTS / "georgiab.ttf")
    assets["f_garamond_semi"] = try_font_uri(FONTS_DIR / r"EBGaramond\EBGaramond-SemiBold.ttf") or try_font_uri(WIN_FONTS / "georgia.ttf")
    return assets


def font_face_css(a: dict) -> str:
    def fmt(uri: str) -> str:
        return "opentype" if uri.lower().endswith(".otf") else "truetype"

    blocks = []
    if a["f_zh_med"]:
        blocks.append(f"@font-face {{ font-family: 'SourceHanSerif'; src: url('{a['f_zh_med']}') format('{fmt(a['f_zh_med'])}'); font-weight: 500; }}")
    if a["f_zh_semibold"]:
        blocks.append(f"@font-face {{ font-family: 'SourceHanSerif'; src: url('{a['f_zh_semibold']}') format('{fmt(a['f_zh_semibold'])}'); font-weight: 600; }}")
    if a["f_zh_bold"]:
        blocks.append(f"@font-face {{ font-family: 'SourceHanSerif'; src: url('{a['f_zh_bold']}') format('{fmt(a['f_zh_bold'])}'); font-weight: 700; }}")
    if a["f_zh_heavy"]:
        blocks.append(f"@font-face {{ font-family: 'SourceHanSerif'; src: url('{a['f_zh_heavy']}') format('{fmt(a['f_zh_heavy'])}'); font-weight: 900; }}")
    if a["f_playfair_bold"]:
        blocks.append(f"@font-face {{ font-family: 'EdSerif'; src: url('{a['f_playfair_bold']}') format('{fmt(a['f_playfair_bold'])}'); font-weight: 700; }}")
    if a["f_garamond_semi"]:
        blocks.append(f"@font-face {{ font-family: 'EdSub'; src: url('{a['f_garamond_semi']}') format('{fmt(a['f_garamond_semi'])}'); font-weight: 600; }}")
    return "\n".join(blocks)


def build_html(a: dict) -> str:
    return f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<style>
  {font_face_css(a)}

  * {{
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }}

  html, body {{
    width: {WIDTH}px;
    height: {HEIGHT}px;
    overflow: hidden;
    background: #151a1f;
    -webkit-font-smoothing: antialiased;
    text-rendering: geometricPrecision;
  }}

  .canvas {{
    position: relative;
    width: {WIDTH}px;
    height: {HEIGHT}px;
    overflow: hidden;
    background: #151a1f;
  }}

  /* TOP HERO TITLE BAND */
  .stage-top {{
    position: absolute;
    left: 0;
    top: 0;
    width: {WIDTH}px;
    height: 214px;
    background: linear-gradient(180deg, #13171b 0%, #181e24 100%);
    z-index: 1;
  }}

  /* LOWER VICTORIAN DEEP EMERALD STAGE */
  .stage-lower {{
    position: absolute;
    left: 0;
    top: 214px;
    width: {WIDTH}px;
    height: 506px;
    background: radial-gradient(ellipse 72% 88% at 50% 48%, #214031 0%, #193326 58%, #13271d 100%);
    z-index: 1;
  }}

  /* FULL-BLEED CHAMPAGNE-GOLD HORIZON DIVIDER (seamless in both 16:9 and 1:1 crop) */
  .gold-divider {{
    position: absolute;
    left: 0;
    right: 0;
    top: 214px;
    height: 2.5px;
    background: #bab086;
    z-index: 30;
  }}

  /* TOP HERO CONTENT (strictly inside centered 720px 1:1 safe zone) */
  .top-hero {{
    position: absolute;
    left: 292px;
    width: 696px;
    top: 0;
    height: 214px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    z-index: 15;
  }}

  .title-row {{
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 16px;
  }}

  .title-logo {{
    width: 54px;
    height: 54px;
    object-fit: contain;
    flex-shrink: 0;
    transform: translateY(2px);
    filter: drop-shadow(0 3px 8px rgba(0, 0, 0, 0.52));
  }}

  .title-zh {{
    font-family: 'SourceHanSerif', serif;
    font-weight: 700;
    font-size: 68px;
    line-height: 1.06;
    letter-spacing: 3px;
    color: #f3ecda;
    text-shadow: 0 3px 10px rgba(0, 0, 0, 0.48);
    white-space: nowrap;
  }}

  .title-en {{
    margin-top: 6px;
    font-family: 'EdSub', Georgia, serif;
    font-weight: 600;
    font-size: 21.5px;
    line-height: 1.06;
    letter-spacing: 4.5px;
    color: #c4b88d;
    white-space: nowrap;
  }}

  .msl-init {{
    font-family: 'EdSerif', Georgia, serif;
    font-weight: 700;
    font-size: 31px;
    color: #f7e4a8;
    text-shadow: 0 0 12px rgba(236, 200, 114, 0.34), 0 2px 6px rgba(0, 0, 0, 0.55);
  }}

  .spec-strip {{
    margin-top: 12px;
    display: flex;
    align-items: center;
    gap: 14px;
  }}
  .spec-pill {{
    padding: 3px 13px;
    font-family: 'EdSerif', Georgia, serif;
    font-weight: 700;
    font-size: 14.5px;
    letter-spacing: 1.6px;
    color: #ebe0b6;
    background: rgba(24, 38, 46, 0.88);
    border: 1.5px solid #b5ab82;
    font-variant-numeric: lining-nums;
  }}
  .spec-text {{
    font-family: 'SourceHanSerif', serif;
    font-weight: 600;
    font-size: 16px;
    letter-spacing: 1px;
    color: #c8be98;
    font-variant-numeric: lining-nums;
  }}

  /* CENTER SHOWCASE PANEL (strictly inside centered 720px 1:1 safe zone: x in [295, 985]) */
  .lookup-card {{
    position: absolute;
    left: 295px;
    width: 690px;
    top: 244px;
    height: 444px;
    background: linear-gradient(180deg, #273947 0%, #202f3b 100%);
    border: 2.5px solid #bab086;
    box-shadow: 0 18px 36px rgba(6, 12, 10, 0.48);
    display: flex;
    flex-direction: column;
    z-index: 15;
  }}

  .card-bar {{
    height: 54px;
    padding: 0 18px;
    background: #1a2630;
    border-bottom: 2px solid rgba(186, 176, 134, 0.65);
    display: flex;
    align-items: center;
    justify-content: space-between;
  }}

  .card-bar-left {{
    display: flex;
    align-items: center;
    gap: 8px;
  }}

  .bar-buff-img {{
    max-width: 28px;
    max-height: 28px;
    width: auto;
    height: auto;
    object-fit: contain;
    display: block;
    filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.55));
  }}

  .card-bar-title {{
    font-family: 'SourceHanSerif', serif;
    font-weight: 700;
    font-size: 20px;
    letter-spacing: 0.8px;
    color: #f0e8d4;
    white-space: nowrap;
  }}
  .card-bar-count {{
    font-family: 'EdSub', Georgia, serif;
    font-weight: 600;
    font-size: 16px;
    letter-spacing: 0.6px;
    color: #b5ac8d;
  }}

  .card-bar-pills {{
    display: flex;
    align-items: center;
    gap: 6px;
  }}
  .bar-pill {{
    padding: 3px 10px;
    font-family: 'SourceHanSerif', serif;
    font-weight: 700;
    font-size: 13.5px;
    letter-spacing: 0.4px;
    color: #c2b898;
    border: 1.5px solid rgba(186, 176, 134, 0.42);
    background: rgba(21, 29, 36, 0.72);
    white-space: nowrap;
  }}
  .bar-pill.active {{
    color: #f3ecda;
    background: #2f4554;
    border-color: #c8be92;
  }}

  .card-rows {{
    flex: 1;
    padding: 15px 18px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 12px;
  }}

  .mrow {{
    flex: 1;
    display: grid;
    grid-template-columns: 78px 60px 1fr auto 108px;
    align-items: center;
    gap: 12px;
    padding: 0 18px 0 14px;
    background: linear-gradient(90deg, rgba(22, 31, 39, 0.88) 0%, rgba(25, 36, 45, 0.78) 100%);
    border: 1.5px solid rgba(186, 176, 134, 0.36);
  }}
  .mrow.is-active {{
    border-left: 4.5px solid #6bd47c;
  }}
  .mrow.is-neg {{
    border-left: 4.5px solid #e47870;
  }}

  .m-cat {{
    font-family: 'SourceHanSerif', serif;
    font-weight: 700;
    font-size: 14.5px;
    color: #d2c7a0;
    text-align: center;
    padding: 5px 4px;
    background: rgba(16, 23, 29, 0.8);
    border: 1px solid rgba(186, 176, 134, 0.32);
    white-space: nowrap;
  }}

  .m-icon-box {{
    width: 58px;
    height: 58px;
    display: flex;
    align-items: center;
    justify-content: center;
  }}
  .m-icon-box img {{
    max-width: 56px;
    max-height: 56px;
    width: auto;
    height: auto;
    object-fit: contain;
    display: block;
    filter: drop-shadow(0 3px 6px rgba(0, 0, 0, 0.55));
  }}

  .m-names {{
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }}
  .m-zh {{
    font-family: 'SourceHanSerif', serif;
    font-weight: 700;
    font-size: 26px;
    line-height: 1.12;
    color: #f4ecda;
    white-space: nowrap;
  }}
  .m-en {{
    font-family: 'EdSub', Georgia, serif;
    font-weight: 600;
    font-size: 16px;
    letter-spacing: 0.3px;
    color: #b8af94;
    white-space: nowrap;
  }}

  .m-status {{
    padding: 5px 11px;
    font-family: 'SourceHanSerif', serif;
    font-weight: 700;
    font-size: 14.5px;
    letter-spacing: 0.8px;
    color: #a6f2b0;
    background: #1b3e26;
    border: 1.5px solid #69c978;
    white-space: nowrap;
  }}
  .m-status.empty {{
    visibility: hidden;
  }}

  .m-val-col {{
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 2px;
  }}
  .m-val {{
    font-family: 'EdSerif', Georgia, serif;
    font-weight: 700;
    font-size: 35px;
    line-height: 1;
    font-variant-numeric: lining-nums tabular-nums;
    text-align: right;
    letter-spacing: 0.3px;
    white-space: nowrap;
  }}
  .m-val.pos {{
    color: #7ee88c;
  }}
  .m-val.neg {{
    color: #f0827a;
  }}
  .m-val-sub {{
    font-family: 'SourceHanSerif', serif;
    font-weight: 500;
    font-size: 12px;
    letter-spacing: 0.5px;
    color: #9e967c;
  }}
</style>
</head>
<body>
<div class="canvas">
  <div class="stage-top"></div>
  <div class="stage-lower"></div>

  <div class="gold-divider"></div>

  <div class="top-hero">
    <div class="title-row">
      <img class="title-logo" src="{a['brand_logo']}" alt="V" />
      <div class="title-zh">修正来源反查面板</div>
    </div>
    <div class="title-en"><span class="msl-init">M</span>ODIFIER &nbsp;<span class="msl-init">S</span>OURCE &nbsp;<span class="msl-init">L</span>OOKUP</div>
    <div class="spec-strip">
      <div class="spec-pill">1.15.* &nbsp;·&nbsp; CMF</div>
      <div class="spec-text">快捷键 / Hotkey V</div>
    </div>
  </div>

  <div class="lookup-card">
    <div class="card-bar">
      <div class="card-bar-left">
        <img class="bar-buff-img" src="{a['ic_buff']}" alt="Authority" />
        <div class="card-bar-title">权威力（%）</div>
        <div class="card-bar-count">(80)</div>
      </div>
      <div class="card-bar-pills">
        <div class="bar-pill active">全部</div>
        <div class="bar-pill">法律</div>
        <div class="bar-pill">科技</div>
        <div class="bar-pill">静态修正</div>
      </div>
    </div>

    <div class="card-rows">
      <div class="mrow is-active">
        <div class="m-cat">法律</div>
        <div class="m-icon-box"><img src="{a['ic_law']}" alt="Isolationism" /></div>
        <div class="m-names">
          <div class="m-zh">孤立主义</div>
          <div class="m-en">Isolationism</div>
        </div>
        <div class="m-status">生效中</div>
        <div class="m-val-col">
          <div class="m-val pos">+50%</div>
          <div class="m-val-sub">权威力</div>
        </div>
      </div>

      <div class="mrow is-active">
        <div class="m-cat">科技</div>
        <div class="m-icon-box"><img src="{a['ic_tech']}" alt="Mass Communication" /></div>
        <div class="m-names">
          <div class="m-zh">大众传媒</div>
          <div class="m-en">Mass Communication</div>
        </div>
        <div class="m-status">已研发</div>
        <div class="m-val-col">
          <div class="m-val pos">+10%</div>
          <div class="m-val-sub">权威力</div>
        </div>
      </div>

      <div class="mrow is-neg">
        <div class="m-cat">静态修正</div>
        <div class="m-icon-box"><img src="{a['ic_static_neg']}" alt="Foreign Administration" /></div>
        <div class="m-names">
          <div class="m-zh">异族政府</div>
          <div class="m-en">Foreign Administration</div>
        </div>
        <div class="m-status empty">—</div>
        <div class="m-val-col">
          <div class="m-val neg">-5%</div>
          <div class="m-val-sub">权威力</div>
        </div>
      </div>
    </div>
  </div>
</div>
</body>
</html>
"""


def verify_render(img: Image.Image) -> list[str]:
    """Verify full-bleed horizon divider, emerald stage, and bottom-right corner mark rendered cleanly."""
    errors = []
    for name, (x, y) in [
        ("divider_left", (40, 215)),
        ("divider_mid", (WIDTH // 2, 215)),
        ("divider_right", (WIDTH - 40, 215)),
    ]:
        r, g, b = img.getpixel((x, y))
        if not (r > 140 and g > 130 and b > 90):
            errors.append(f"{name}@{x},{y}={r,g,b}")

    for name, (x, y) in [
        ("emerald_mid_bottom", (WIDTH // 2, HEIGHT - 24)),
        ("emerald_left_space", (150, 450)),
        ("emerald_right_space", (WIDTH - 150, 450)),
    ]:
        r, g, b = img.getpixel((x, y))
        if not (g > r + 8 and g > 30):
            errors.append(f"{name}@{x},{y}={r,g,b}")

    # Check V brand logo beside title (inside top-hero left side) rendered bright gold pixels
    logo_crop = img.crop((300, 30, 410, 125))
    max_r = logo_crop.getextrema()[0][1]
    if max_r < 140:
        errors.append(f"title_logo_max_r={max_r}")

    return errors


def render_once(browser: str, html_path: Path, raw_png: Path, profile_dir: Path, scale: int) -> Image.Image:
    if raw_png.exists():
        raw_png.unlink()
    cmd = [
        browser,
        "--headless=new",
        "--no-sandbox",
        "--disable-gpu",
        "--disable-crash-reporter",
        "--hide-scrollbars",
        "--allow-file-access-from-files",
        "--run-all-compositor-stages-before-draw",
        "--disable-new-content-rendering-timeout",
        f"--force-device-scale-factor={scale}",
        f"--user-data-dir={profile_dir}",
        f"--window-size={WIDTH},{HEIGHT}",
        "--virtual-time-budget=5000",
        f"--screenshot={raw_png}",
        file_uri(html_path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
    if res.returncode != 0 or not raw_png.exists():
        print("Browser stdout:", res.stdout)
        print("Browser stderr:", res.stderr)
        raise RuntimeError(f"Headless screenshot failed (scale={scale}, code={res.returncode})")

    rendered = Image.open(raw_png).convert("RGB")
    if rendered.size != (WIDTH, HEIGHT):
        rendered = rendered.resize((WIDTH, HEIGHT), Image.Resampling.LANCZOS)
    return rendered


def save_under_limit(img: Image.Image, out_path: Path) -> int:
    rgb = img.convert("RGB")
    rgb.save(out_path, format="PNG", optimize=True, compress_level=9)
    size = out_path.stat().st_size
    if size <= MAX_BYTES:
        return size
    q = rgb.quantize(colors=256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.FLOYDSTEINBERG)
    q.save(out_path, format="PNG", optimize=True, compress_level=9)
    return out_path.stat().st_size


def build():
    browser = find_browser()
    tmp_dir = Path(tempfile.mkdtemp(prefix="vic3_thumb_clean_"))
    try:
        assets = prepare_assets()
        html_path = tmp_dir / "thumbnail.html"
        html_path.write_text(build_html(assets), encoding="utf-8")

        rendered = None
        last_errors = []
        for scale in (2, 1):
            raw_png = tmp_dir / f"render_{scale}x.png"
            profile_dir = tmp_dir / f"prof_{scale}x"
            profile_dir.mkdir(parents=True, exist_ok=True)
            img = render_once(browser, html_path, raw_png, profile_dir, scale)
            errs = verify_render(img)
            if not errs:
                rendered = img
                print(f"Render verified cleanly at {scale}x scale.")
                break
            print(f"Render at {scale}x failed pixel check: {errs}")
            last_errors = errs

        if rendered is None:
            raise RuntimeError(f"All render attempts failed verification: {last_errors}")

        size_bytes = save_under_limit(rendered, OUT_PATH)
        print(f"Saved {OUT_PATH} ({WIDTH}x{HEIGHT}), size = {size_bytes:,} bytes ({size_bytes / 1024:.1f} KB)")
        if size_bytes >= 1024 * 1024:
            raise RuntimeError(f"Output exceeds 1 MB limit: {size_bytes} bytes")
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


if __name__ == "__main__":
    build()
