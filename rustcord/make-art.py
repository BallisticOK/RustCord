"""Draws RustCord's icons and setup pictures from branding/. Needs Pillow.
Usage: python rustcord/make-art.py <path to rustcord-app-1024.png>"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

gui = Path(__file__).resolve().parents[1] / "crates/rustcord-installer-gui/assets"
app = Image.open(sys.argv[1]).convert("RGBA")
app = app.crop(app.getbbox())
side = max(app.size)
logo = Image.new("RGBA", (side, side))
logo.paste(app, ((side - app.width) // 2, (side - app.height) // 2))


def sized(n):
    return logo.resize((n, n), Image.LANCZOS)


sized(256).save(gui / "icon/icon-256.png")
sized(1024).save(gui / "icon/icon-1024.png")
sized(256).save(gui / "icon/icon.ico", sizes=[(n, n) for n in (16, 24, 32, 48, 64, 128, 256)])
sized(1024).save(gui / "icon/icon.icns")


def font(name, size):
    return ImageFont.truetype(str(gui / f"fonts/Onest-{name}.ttf"), size)


dark = (0x1E, 0x1F, 0x22)
side_bar = Image.new("RGB", (164, 314), dark)
side_bar.paste(sized(84), (40, 76), sized(84))
d = ImageDraw.Draw(side_bar)
d.text((82, 186), "RustCord", font=font("SemiBold", 20), fill="white", anchor="ma")
d.text((82, 214), "for the new Discord", font=font("Regular", 11), fill=(0xB5, 0xBA, 0xC1), anchor="ma")
side_bar.save(gui / "installer/nsis-sidebar.bmp")
head = Image.new("RGB", (150, 57), dark)
head.paste(sized(38), (104, 9), sized(38))
head.save(gui / "installer/nsis-header.bmp")
dmg = Image.new("RGB", (640, 400), (0xF2, 0xF3, 0xF5))
d = ImageDraw.Draw(dmg)
d.text((320, 46), "Install RustCord", font=font("SemiBold", 22), fill=dark, anchor="ma")
d.text((320, 80), "Drag RustCord into Applications", font=font("Regular", 13), fill=(0x5C, 0x5E, 0x66), anchor="ma")
d.line((266, 190, 370, 190), fill=dark, width=2)
d.polygon([(370, 184), (381, 190), (370, 196)], fill=dark)
dmg.save(gui / "installer/dmg-background.png")
