"""
Builds website/assets/prezo_commercial_demo.mp4 (1920x1080, 24fps, H.264) using real 390x844 mobile screenshots.
Covers: Problem -> Part 1: Field Rep Mobile (Planner, Doctors, <30s Check-In, Doctor 360, My Days, Products)
-> Part 2: Manager & CEO Mobile (Follow-up Tracking, Command Center, Team Visits, Executive Reports)
-> Optional AI Pro -> 30-Day Pilot CTA.
Fast rendering via pre-composited frames + smooth ffmpeg zoompan/crossfade or fast PIL crop.
"""
import os
import subprocess
import tempfile
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
MOBILE = ROOT / "website" / "assets" / "mobile"
OUT_MP4 = ROOT / "website" / "assets" / "prezo_commercial_demo.mp4"
POSTER_OUT = ROOT / "website" / "assets" / "demo-poster.png"

W, H = 1920, 1080
FPS = 24

BG_LIGHT = (248, 250, 252)
NAVY = (15, 39, 68)
BLUE = (29, 78, 216)
TEAL = (15, 118, 110)
SLATE = (71, 85, 105)
BORDER = (226, 232, 240)
WHITE = (255, 255, 255)
SOFT_BLUE = (239, 246, 255)
SOFT_TEAL = (240, 253, 250)
AMBER_BG = (254, 243, 199)
AMBER_FG = (180, 83, 9)
PHONE_FRAME = (15, 23, 42)


def load_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    candidates = (
        ["C:/Windows/Fonts/segoeuib.ttf", "C:/Windows/Fonts/arialbd.ttf"]
        if bold
        else ["C:/Windows/Fonts/segoeui.ttf", "C:/Windows/Fonts/arial.ttf"]
    )
    for p in candidates:
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


F_EYEBROW = load_font(24, bold=True)
F_TITLE = load_font(58, bold=True)
F_SUB = load_font(32, bold=False)
F_CARD_H = load_font(30, bold=True)
F_CARD_P = load_font(25, bold=False)
F_BADGE = load_font(22, bold=True)
F_LABEL = load_font(22, bold=True)


def wrap_text(draw: ImageDraw.ImageDraw, text: str, font, max_width: int) -> list[str]:
    words = text.split()
    lines, cur = [], ""
    for w in words:
        test = f"{cur} {w}".strip()
        bbox = draw.textbbox((0, 0), test, font=font)
        if bbox[2] - bbox[0] <= max_width:
            cur = test
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def draw_rounded_rect(draw: ImageDraw.ImageDraw, xy, radius, fill, outline=None, width=2):
    draw.rounded_rectangle(xy, radius=radius, fill=fill, outline=outline, width=width)


def paste_phone(canvas: Image.Image, draw: ImageDraw.ImageDraw, shot_path: Path, x: int, y: int, phone_h: int, label: str = ""):
    shot = Image.open(shot_path).convert("RGB")
    pad = 14
    inner_h = phone_h - pad * 2
    inner_w = int(inner_h * (shot.width / shot.height))
    phone_w = inner_w + pad * 2

    # Subtle shadow
    draw_rounded_rect(draw, [x + 10, y + 14, x + phone_w + 10, y + phone_h + 14], 44, (203, 213, 225))
    # Phone bezel
    draw_rounded_rect(draw, [x, y, x + phone_w, y + phone_h], 42, PHONE_FRAME)
    # Screen
    resized = shot.resize((inner_w, inner_h), Image.Resampling.LANCZOS)
    canvas.paste(resized, (x + pad, y + pad))

    if label:
        lw = draw.textbbox((0, 0), label, font=F_LABEL)[2] + 36
        lx = x + (phone_w - lw) // 2
        ly = y + phone_h + 16
        draw_rounded_rect(draw, [lx, ly, lx + lw, ly + 40], 20, WHITE, outline=BORDER, width=2)
        draw.text((lx + 18, ly + 8), label, font=F_LABEL, fill=NAVY)


def render_title_slide(eyebrow: str, headline: str, bullets: list[str], footer: str) -> Image.Image:
    img = Image.new("RGB", (W, H), BG_LIGHT)
    draw = ImageDraw.Draw(img)
    draw.rectangle([0, 0, W, 10], fill=BLUE)
    draw_rounded_rect(draw, [100, 100, 1820, 980], 32, WHITE, outline=BORDER, width=2)

    draw_rounded_rect(draw, [170, 175, 760, 228], 26, SOFT_BLUE)
    draw.text((198, 188), eyebrow.upper(), font=F_EYEBROW, fill=BLUE)

    y = 268
    for line in wrap_text(draw, headline, F_TITLE, 1500):
        draw.text((170, y), line, font=F_TITLE, fill=NAVY)
        y += 74

    y += 32
    card_w, gap = 475, 42
    for i, b in enumerate(bullets):
        cx = 170 + i * (card_w + gap)
        draw_rounded_rect(draw, [cx, y, cx + card_w, y + 265], 20, SOFT_TEAL if i == 1 else BG_LIGHT, outline=BORDER, width=2)
        draw_rounded_rect(draw, [cx + 26, y + 26, cx + 72, y + 72], 22, TEAL if i == 1 else NAVY)
        draw.text((cx + 41, y + 33), str(i + 1), font=F_CARD_H, fill=WHITE)
        by = y + 96
        for bl in wrap_text(draw, b, F_CARD_P, card_w - 52):
            draw.text((cx + 26, by), bl, font=F_CARD_P, fill=NAVY)
            by += 35

    draw_rounded_rect(draw, [170, 865, 860, 920], 14, SOFT_BLUE)
    draw.text((196, 879), footer, font=F_BADGE, fill=NAVY)
    return img


def render_dual_mobile_slide(
    badge: str,
    title: str,
    subtitle: str,
    points: list[str],
    shot1: Path,
    label1: str,
    shot2: Path,
    label2: str,
    role_color=TEAL,
    is_pro: bool = False,
) -> Image.Image:
    img = Image.new("RGB", (W, H), BG_LIGHT)
    draw = ImageDraw.Draw(img)
    draw.rectangle([0, 0, W, 10], fill=role_color)

    # Left storytelling panel (x: 85..820)
    pill_bg = AMBER_BG if is_pro else (SOFT_BLUE if role_color == BLUE else SOFT_TEAL)
    pill_fg = AMBER_FG if is_pro else role_color
    pw = draw.textbbox((0, 0), badge.upper(), font=F_BADGE)[2] + 48
    draw_rounded_rect(draw, [85, 110, 85 + pw, 160], 24, pill_bg)
    draw.text((109, 122), badge.upper(), font=F_BADGE, fill=pill_fg)

    y = 192
    for line in wrap_text(draw, title, F_TITLE, 730):
        draw.text((85, y), line, font=F_TITLE, fill=NAVY)
        y += 70

    y += 14
    for line in wrap_text(draw, subtitle, F_SUB, 720):
        draw.text((85, y), line, font=F_SUB, fill=SLATE)
        y += 44

    y += 30
    for pt in points:
        draw_rounded_rect(draw, [85, y, 800, y + 104], 16, WHITE, outline=BORDER, width=2)
        draw_rounded_rect(draw, [110, y + 38, 130, y + 58], 10, role_color)
        py = y + 20
        for line in wrap_text(draw, pt, F_CARD_P, 630):
            draw.text((152, py), line, font=F_CARD_P, fill=NAVY)
            py += 33
        y += 122

    # Right Dual Mobile Phones (tall 870px portrait frames)
    paste_phone(img, draw, shot1, 880, 75, 870, label1)
    paste_phone(img, draw, shot2, 1365, 75, 870, label2)
    return img


def main():
    slides = [
        (
            5.5,
            render_title_slide(
                "A Story Every Pharma Founder Knows",
                "10 Clinics Visited. Zero Real Notes at 9 PM.",
                [
                    "Reps ride 70 km a day. Typing 15 English fields at night fails — so you get '10 done sir' on WhatsApp.",
                    "Karthik speaks 20s in Tamil outside the clinic. Prezo captures notes, promises & next visit before he starts his bike.",
                    "Managers and CEOs see live follow-ups, My Days, and headquarters trends without chasing anyone.",
                ],
                "Built for Indian Pharma, Nutra, OTC & Medical-Device Teams",
            ),
        ),
        (
            6.5,
            render_dual_mobile_slide(
                "Chapter 1 · 8:45 AM · Karthik’s Morning",
                "Knows Exactly Who Needs a Visit Today",
                "No wasted driving. Focus and overdue doctors appear right on his phone.",
                [
                    "Daily Planner tracks Planned, Visited, Pending & Missed calls",
                    "My Doctors highlights Focus priority and overdue days",
                    "One-tap Add to Plan or Log outside every clinic",
                ],
                MOBILE / "rep-planner.png",
                "Daily Planner",
                MOBILE / "rep-doctors.png",
                "My Doctors",
                role_color=BLUE,
            ),
        ),
        (
            7.0,
            render_dual_mobile_slide(
                "Chapter 2 · 10:40 AM · Outside the Clinic",
                "Speaks 20 Seconds Before Starting His Bike",
                "No midnight typing backlog. Tamil, Malayalam, Hindi, or English — saved on the spot.",
                [
                    "Captures Commitment, Interaction Vibe & Products Discussed",
                    "Doctor 360 saves promises & next visit date in his language",
                    "Rep checks and confirms before saving — clean data every day",
                ],
                MOBILE / "rep-visit-log.png",
                "<30s Voice / Tap Log",
                MOBILE / "rep-doctor-360.png",
                "Doctor 360 History",
                role_color=BLUE,
            ),
        ),
        (
            6.0,
            render_dual_mobile_slide(
                "Chapter 3 · End of Day · Zero Paperwork",
                "Attendance, Field Days & Medicines Tracked",
                "Every visit automatically updates Karthik’s monthly field calendar.",
                [
                    "My Days tracks active field days, visits, leaves & meetings",
                    "Medicine Portfolio gives instant MRP and category answers",
                    "Zero evening Excel sheets or WhatsApp copy-pasting",
                ],
                MOBILE / "rep-my-days.png",
                "My Days Calendar",
                MOBILE / "rep-products.png",
                "Medicine Portfolio",
                role_color=BLUE,
            ),
        ),
        (
            7.0,
            render_dual_mobile_slide(
                "Chapter 4 · 4:15 PM · Manager’s Phone",
                "Spots Missed Calls While Market Is Open",
                "No more 8 PM group messages asking who met which doctor.",
                [
                    "Follow-up Tracking shows Planned, Visited, Pending & Missed",
                    "Per-rep roster across Chennai, Kochi, Madurai & Coimbatore",
                    "Read real clinic feedback across regional languages live",
                ],
                MOBILE / "mgr-followups.png",
                "Follow-up Tracking",
                MOBILE / "mgr-team-visits.png",
                "Team Visit Audit",
                role_color=TEAL,
            ),
        ),
        (
            6.5,
            render_dual_mobile_slide(
                "Chapter 5 · 9:00 AM · Founder’s Review",
                "Truth, Not Month-End Guesswork",
                "See real commitments, Focus doctor coverage, and export division PDFs in one tap.",
                [
                    "Command Center rolls up Rep, AM & DM visits automatically",
                    "Tracks Doctors Met Twice, Commitments & Secondary Sales",
                    "One-tap Executive Report PDF export for Monday reviews",
                ],
                MOBILE / "mgr-overview.png",
                "Command Center",
                MOBILE / "mgr-reports.png",
                "Executive Reports",
                role_color=TEAL,
            ),
        ),
        (
            5.5,
            render_dual_mobile_slide(
                "Optional Pro Upgrade · AI Intelligence",
                "Pre-Visit Prep & Engagement Analytics",
                "Optional AI upgrade once core reporting runs smoothly — never forced on day one.",
                [
                    "Managers see which talk-card angles drive doctor engagement",
                    "Tracks commitment conversion rate vs product-only pitches",
                    "Surfaces open signals (new clinic, conference) automatically",
                ],
                MOBILE / "mgr-prep-pro.png",
                "Manager Prep Results",
                MOBILE / "rep-visits-history.png",
                "Visit Notes & Signals",
                role_color=NAVY,
                is_pro=True,
            ),
        ),
        (
            5.0,
            render_title_slide(
                "Low-Risk 30-Day Field Pilot",
                "Test Prezo With 5–10 Reps on Their Phones.",
                [
                    "Core Plan: ₹799 / rep / month — full Rep & Manager mobile platform.",
                    "Pro Plan: ₹1,499 / rep / month — adds optional AI Talk Cards & Live Voice.",
                    "100% of pilot fee credited toward your first annual invoice.",
                ],
                "Tetraedge Tech · Book Your 30-Day Pilot Below",
            ),
        ),
    ]

    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        slide_files = []
        # Save poster from Slide 1 (Part 1 mobile dual view)
        slides[1][1].save(POSTER_OUT, "PNG", optimize=True)

        concat_txt = tmp_path / "concat.txt"
        lines = []
        for idx, (dur, img) in enumerate(slides):
            p = tmp_path / f"slide_{idx:02d}.png"
            img.save(p, "PNG")
            lines.append(f"file '{p.as_posix()}'\n")
            lines.append(f"duration {dur}\n")
        # Repeat last file as required by ffmpeg concat demuxer
        lines.append(f"file '{(tmp_path / f'slide_{len(slides)-1:02d}.png').as_posix()}'\n")
        concat_txt.write_text("".join(lines), encoding="utf-8")

        OUT_MP4.parent.mkdir(parents=True, exist_ok=True)
        cmd = [
            "ffmpeg",
            "-y",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            str(concat_txt),
            "-vf",
            f"fps={FPS},format=yuv420p",
            "-c:v",
            "libx264",
            "-crf",
            "23",
            "-preset",
            "medium",
            "-movflags",
            "+faststart",
            str(OUT_MP4),
        ]
        subprocess.run(cmd, check=True)
        print(f"Generated {OUT_MP4} ({OUT_MP4.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
