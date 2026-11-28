# Generates Android launcher icons from the app's own icon-512.png (no redesign).
import os, shutil
from PIL import Image
sizes = {"mdpi":48,"hdpi":72,"xhdpi":96,"xxhdpi":144,"xxxhdpi":192}
src = Image.open("icon-512.png").convert("RGBA")
res = "android/app/src/main/res"
shutil.rmtree(f"{res}/mipmap-anydpi-v26", ignore_errors=True)
for d,s in sizes.items():
    p = f"{res}/mipmap-{d}"
    os.makedirs(p, exist_ok=True)
    img = src.resize((s,s), Image.LANCZOS)
    img.save(f"{p}/ic_launcher.png")
    img.save(f"{p}/ic_launcher_round.png")
    for f in ("ic_launcher_foreground.png",):
        if os.path.exists(f"{p}/{f}"): os.remove(f"{p}/{f}")
