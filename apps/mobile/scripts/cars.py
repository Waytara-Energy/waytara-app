"""Makes the app's car pictures from the originals (one folder per brand, "<Brand> EV cars/<Model>.png", black cars on a transparent
background). Each picture is cropped to the car itself, which also leaves out the mark in the bottom-right corner of the originals.

  python scripts/cars.py "D:/Manoj-Waytara/Assets"

Writes, from apps/mobile:
- assets/cars/<brand>-<model>.webp         900 px wide, for the screens (bundled in the app: shown at once, no internet needed)
- modules/live-charge/android/src/main/res/drawable-nodpi/car_<brand>_<model>.webp   256 px square, for the live charging notification
- src/data/car-pictures.ts                 which picture belongs to which car
"""
import glob, os, re, sys
from PIL import Image

src = sys.argv[1]
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
app_dir = os.path.join(here, "assets", "cars")
note_dir = os.path.join(here, "modules", "live-charge", "android", "src", "main", "res", "drawable-nodpi")
os.makedirs(app_dir, exist_ok=True)
os.makedirs(note_dir, exist_ok=True)

slug = lambda s: re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")
entries = []
for f in sorted(glob.glob(os.path.join(src, "*", "*.png"))):
    brand = os.path.basename(os.path.dirname(f)).split(" ")[0]
    model = os.path.splitext(os.path.basename(f))[0]
    im = Image.open(f).convert("RGBA")
    W, H = im.size
    # faint haze around the car goes; its soft shadow stays
    r, g, b, a = im.split()
    a = a.point(lambda v: 0 if v < 6 else v)
    im = Image.merge("RGBA", (r, g, b, a))
    solid = a.point(lambda v: 255 if v > 24 else 0)
    # the corner mark sits below the car: look only above the bottom 300 px for the car's right end, and take the car's full height
    top_part = solid.crop((0, 0, W, H - 300)).getbbox()
    left_part = solid.crop((0, 0, W - 300, H)).getbbox()
    box = (min(top_part[0], left_part[0]), min(top_part[1], left_part[1]), max(top_part[2], left_part[2]), max(top_part[3], left_part[3]))
    pad = 12
    car = im.crop((max(0, box[0] - pad), max(0, box[1] - pad), min(W, box[2] + pad), min(H, box[3] + pad)))

    name = f"{slug(brand)}-{slug(model)}"
    wide = car.copy()
    wide.thumbnail((900, 900), Image.LANCZOS)
    wide.save(os.path.join(app_dir, name + ".webp"), "WEBP", quality=82, method=6)

    square = Image.new("RGBA", (256, 256), (0, 0, 0, 0))
    small = car.copy()
    small.thumbnail((248, 248), Image.LANCZOS)
    square.paste(small, ((256 - small.width) // 2, (256 - small.height) // 2), small)
    square.save(os.path.join(note_dir, "car_" + name.replace("-", "_") + ".webp"), "WEBP", quality=85, method=6)
    entries.append((brand, model, name, wide.size))

lines = [
    "// Made by scripts/cars.py from the original pictures: do not edit by hand. Bundled in the app, so a car shows at once, also offline.",
    "// key: what the live charging notification asks Android for (drawable car_<key>).",
    "",
    "export interface CarPicture {",
    "  brand: string;",
    "  model: string;",
    "  key: string;",
    "  /** width / height of the picture */",
    "  ratio: number;",
    "  src: number;",
    "}",
    "",
    "export const CAR_PICTURES: CarPicture[] = [",
]
for brand, model, name, (w, h) in entries:
    lines.append(f'  {{ brand: "{brand}", model: "{model}", key: "{name.replace("-", "_")}", ratio: {w / h:.3f}, src: require("../../assets/cars/{name}.webp") }},')
lines += ["];", ""]
open(os.path.join(here, "src", "data", "car-pictures.ts"), "w", encoding="utf-8", newline="\n").write("\n".join(lines))
print(len(entries), "cars")
