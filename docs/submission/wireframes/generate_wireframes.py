# Generates the Prezo wireframes as one SVG (importable into Figma: drag the file onto a Figma canvas).
W, H = 1820, 900
PH_W, PH_H, PH_Y = 390, 620, 70
XS = [40, 480, 920, 1360]
INK, GREY, LINE, PANEL = '#202124', '#5F6368', '#DADCE0', '#F8F9FA'
BLUE, LBLUE, GRN, LGRN, AMB, LAMB, RED, LRED, ORG = '#1A73E8', '#E8F0FE', '#188038', '#E6F4EA', '#B06000', '#FEF3C7', '#D93025', '#FCE8E6', '#F97316'
out = []
add = out.append


def esc(s): return s.replace('&', '&amp;').replace('<', '&lt;')


def rect(x, y, w, h, fill='#fff', stroke=LINE, r=8, sw=1, id=None):
    add(f'<rect {f"id=\"{id}\" " if id else ""}x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"/>')


def text(x, y, s, size=12, fill=INK, weight=400, anchor='start', id=None):
    add(f'<text {f"id=\"{id}\" " if id else ""}x="{x}" y="{y}" font-family="Inter, Arial, sans-serif" font-size="{size}" font-weight="{weight}" fill="{fill}" text-anchor="{anchor}">{esc(s)}</text>')


def line(x1, y1, x2, y2, stroke=LINE, sw=1, dash=''):
    add(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{stroke}" stroke-width="{sw}" {f"stroke-dasharray=\"{dash}\"" if dash else ""}/>')


def btn(x, y, w, h, label, fill='#fff', stroke=LINE, color=INK, size=11, weight=600, r=8, id=None):
    rect(x, y, w, h, fill, stroke, r, id=id)
    text(x + w / 2, y + h / 2 + size * 0.35, label, size, color, weight, 'middle')


def bars(x, y, w, n):  # grey text placeholder lines
    for i in range(n):
        ww = w if i < n - 1 else w * 0.6
        rect(x, y + i * 12, ww, 6, '#E3E5E8', 'none', 3)


LEG = {0: [], 1: [], 2: [], 3: []}
CUR = [0]


def note(x, y, label, tx, ty):
    """Numbered orange badge on the screen; the label goes in the legend under the phone."""
    LEG[CUR[0]].append(label)
    n = len(LEG[CUR[0]])
    add(f'<circle cx="{tx}" cy="{ty}" r="10" fill="{ORG}" stroke="#fff" stroke-width="2"/>')
    text(tx, ty + 4, str(n), 11, '#fff', 800, 'middle')


add(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">')
rect(0, 0, W, H, '#FFFFFF', 'none', 0)
text(40, 36, 'Prezo wireframes: the four key screens inside the existing field-force app', 20, INK, 700)
text(40, 56, 'Mobile web, 390 px wide. Numbered orange badges mark what Prezo adds; the legend sits under each screen.', 13, GREY)
titles = ['1  My Doctors', '2  Doctor profile: PREP (AI) tab', '3  Log Visit, by voice', '4  Manager: Prep results']
for i, x in enumerate(XS):
    text(x, 88 - 14, titles[i], 14, BLUE, 700)

# frames
for i, x in enumerate(XS):
    rect(x, PH_Y + 8, PH_W, PH_H, '#FFFFFF', '#9AA0A6', 22, 2, id=f'frame-{i+1}')

# ================= 1 MY DOCTORS
CUR[0] = 0
x, y0 = XS[0], PH_Y + 8
rect(x, y0, PH_W, 50, PANEL, 'none', 22); rect(x, y0 + 30, PH_W, 20, PANEL, 'none', 0)
text(x + 16, y0 + 31, '≡', 20, INK, 700); rect(x + 48, y0 + 14, 22, 22, ORG, 'none', 6); text(x + 80, y0 + 31, 'Prezo', 15, INK, 700)
add(f'<circle cx="{x+330}" cy="{y0+25}" r="12" fill="#E3E5E8"/>'); add(f'<circle cx="{x+362}" cy="{y0+25}" r="13" fill="#7C6CF2"/>'); text(x + 362, y0 + 30, 'K', 12, '#fff', 700, 'middle')
text(x + 16, y0 + 82, 'Doctors', 18, INK, 700); text(x + 92, y0 + 82, '5 doctors', 12, GREY)
rect(x + 16, y0 + 96, PH_W - 32, 30, '#FFF8E1', '#F6D77A', 8); text(x + 28, y0 + 115, 'November birthdays: 1 doctor', 11, AMB, 600); btn(x + 290, y0 + 101, 70, 20, 'View list', ORG, ORG, '#fff', 10, 700, 10)
rect(x + 16, y0 + 136, PH_W - 32, 34, '#fff', LINE, 8); text(x + 30, y0 + 158, 'Search doctors', 12, '#9AA0A6')
for j, (lab, w) in enumerate([('All', 34), ('Planned today', 96), ('Overdue', 62), ('Focus', 50)]):
    xx = x + 16 + sum([34, 96, 62, 50][:j]) + j * 8
    btn(xx, y0 + 182, w, 24, lab, BLUE if j == 0 else '#fff', BLUE if j == 0 else LINE, '#fff' if j == 0 else INK, 10.5)
docs = [('Dr. UMA MENON', 'Paediatrics · T Nagar, Chennai', 'Focus  ·  Visited 15 Nov'), ('Dr. PRIYA SUBRAMANIAN', 'Paediatrics · T Nagar, Chennai', 'Focus  ·  Visited 20 Nov'), ('Dr. IMRAN MATHEW', 'Paediatrics · Mylapore, Chennai', 'Core  ·  Visited 6 Nov')]
for j, (n, s, c) in enumerate(docs):
    yy = y0 + 222 + j * 96
    rect(x + 16, yy, PH_W - 32, 86, '#fff', LINE, 12)
    text(x + 30, yy + 26, n, 13, INK, 700); text(x + 30, yy + 44, s, 11, GREY)
    rect(x + 30, yy + 54, 150, 18, '#F1F3F4', 'none', 9); text(x + 40, yy + 67, c, 10, GREY, 600)
    btn(x + 276, yy + 22, 46, 44, 'Prep', LAMB, '#F6D77A', AMB, 11, 700, 10, id=f'prep-btn-{j+1}'); btn(x + 328, yy + 22, 34, 44, 'Log', LBLUE, 'none', BLUE, 10, 700, 10)
rect(x, y0 + PH_H - 60, PH_W, 60, PANEL, 'none', 22); rect(x, y0 + PH_H - 60, PH_W, 24, PANEL, 'none', 0); line(x, y0 + PH_H - 60, x + PH_W, y0 + PH_H - 60)
for j, lab in enumerate(['Home', 'Plan', 'Doctors', 'Visits', 'My days']):
    text(x + 39 + j * 78, y0 + PH_H - 22, lab, 10, BLUE if j == 2 else GREY, 700 if j == 2 else 500, 'middle')
note(0, 0, 'Prep: opens the AI talk card', x + 276, y0 + 240)

# ================= 2 PREP TAB
CUR[0] = 1
x = XS[1]
rect(x + 10, y0 + 10, PH_W - 20, PH_H - 20, '#fff', LINE, 14)
text(x + 24, y0 + 40, 'Dr. PRIYA SUBRAMANIAN', 14, INK, 700); btn(x + 218, y0 + 26, 70, 18, 'PAEDIATRICS', LBLUE, 'none', BLUE, 8, 700, 9); text(x + 350, y0 + 38, '×', 18, GREY)
for j, lab in enumerate(['OVERVIEW', 'PREP (AI)', 'ACTIVITY', 'SALES']):
    text(x + 24 + j * 86, y0 + 74, lab, 10, BLUE if j == 1 else GREY, 700)
line(x + 106, y0 + 80, x + 170, y0 + 80, BLUE, 2.5); line(x + 10, y0 + 82, x + PH_W - 10, y0 + 82)
rect(x + 22, y0 + 94, PH_W - 44, 62, '#F8FAFC', LINE, 6); text(x + 32, y0 + 112, 'Where you left off', 11, INK, 700)
bars(x + 32, y0 + 120, 280, 3); text(x + 32, y0 + 152, 'Last time the AI suggested: News · Local  →  Engaged', 9.5, GREY)
btn(x + 22, y0 + 166, 168, 26, 'தமிழ்', INK, INK, '#fff', 11, 700); btn(x + 196, y0 + 166, 168, 26, 'English', '#fff', LINE, INK, 11, 600)
btn(x + 22, y0 + 200, 58, 18, '3 angles', INK, INK, '#fff', 9, 600, 9); btn(x + 86, y0 + 200, 84, 18, '🔊 Listen to card', '#fff', LINE, INK, 9, 600, 9); btn(x + 290, y0 + 198, 74, 22, 'Regenerate', '#fff', LINE, INK, 9.5, 600, 8)
bars(x + 22, y0 + 232, 340, 3)
text(x + 22, y0 + 284, 'Read the room', 11, INK, 700)
for j, lab in enumerate(['Busy', 'Relaxed', 'Curious', 'Low mood']):
    btn(x + 22 + j * 86, y0 + 292, 80, 22, lab, '#fff', LINE, INK, 9.5)
rect(x + 22, y0 + 326, PH_W - 44, 196, '#fff', LINE, 8); text(x + 32, y0 + 345, 'PERSONAL', 9, GRN, 800); btn(x + 300, y0 + 334, 54, 20, '🔊 Listen', '#fff', LINE, INK, 9, 600, 8)
text(x + 32, y0 + 364, 'Headline: the real story, in one line', 11.5, INK, 700)
bars(x + 40, y0 + 374, 300, 3); text(x + 32, y0 + 418, 'Read it: source ↗  ·  date', 10, BLUE, 600)
rect(x + 32, y0 + 428, PH_W - 64, 84, '#F8F9FA', LINE, 8); text(x + 42, y0 + 445, 'Open with', 10, GREY, 700); btn(x + 262, y0 + 434, 50, 18, 'Quick', INK, INK, '#fff', 9, 700, 6); btn(x + 314, y0 + 434, 38, 18, 'Deeper', '#fff', LINE, INK, 8.5, 600, 6)
text(x + 42, y0 + 466, '“A line that mentions this exact story…”', 10.5, INK, 700); bars(x + 42, y0 + 476, 296, 2)
btn(x + 22, y0 + PH_H - 74, 166, 34, '+ Log Visit', BLUE, BLUE, '#fff', 12, 700, 8); btn(x + 196, y0 + PH_H - 74, 168, 34, 'Record Sales', GRN, GRN, '#fff', 12, 700, 8)
note(0, 0, 'Where you left off: last visit, promise, AI history', x + 22, y0 + 98)
note(0, 0, 'Language switch: rep language or English', x + 22, y0 + 170)
note(0, 0, 'Listen: Gemini reads the card to the headset', x + 86, y0 + 202)
note(0, 0, 'Exact source link, checked before saving', x + 22, y0 + 415)

# ================= 3 LOG VISIT
CUR[0] = 2
x = XS[2]
rect(x + 20, y0 + 14, PH_W - 40, PH_H - 28, '#fff', LINE, 18)
text(x + 36, y0 + 42, '← Back', 11, GREY, 600); text(x + 104, y0 + 40, 'CHECK-IN', 8, BLUE, 800); text(x + 104, y0 + 54, 'Dr. PRIYA SUBRAMANIAN', 12.5, INK, 700); text(x + 340, y0 + 46, '×', 18, GREY)
line(x + 20, y0 + 66, x + PH_W - 20, y0 + 66)
text(x + 36, y0 + 86, 'DOCTOR COMMITMENT', 9, GREY, 800)
for j, lab in enumerate(['Committed', 'Partial', 'Uncommitted']):
    btn(x + 36 + j * 104, y0 + 94, 98, 40, lab, '#fff', '#202124' if j == 2 else LINE, INK, 10, 700, 8, )
text(x + 36, y0 + 156, 'VISIT DATE', 9, GREY, 800); text(x + 196, y0 + 156, 'VISIT TIME', 9, GREY, 800)
rect(x + 36, y0 + 162, 150, 28, '#fff', LINE, 8); text(x + 46, y0 + 180, '11/20/2026', 11, INK, 600); rect(x + 196, y0 + 162, 150, 28, '#fff', LINE, 8); text(x + 206, y0 + 180, '09:44 PM', 11, INK, 600)
text(x + 36, y0 + 212, 'INTERACTION VIBE', 9, GREY, 800); btn(x + 36, y0 + 220, 150, 44, '🔥 Interested', '#fff', LINE, INK, 10.5, 700, 8); btn(x + 196, y0 + 220, 150, 44, '😐 Neutral', '#fff', LINE, INK, 10.5, 700, 8)
text(x + 36, y0 + 286, 'PRODUCTS DISCUSSED', 9, GREY, 800); rect(x + 36, y0 + 294, 310, 30, '#fff', LINE, 8); text(x + 48, y0 + 313, 'Search and add products…', 11, '#9AA0A6')
btn(x + 36, y0 + 338, 310, 38, '🎙  Speak your visit (Tamil, Malayalam, Hindi or English)', INK, INK, '#fff', 10.5, 700, 8, id='speak-btn')
text(x + 36, y0 + 396, 'AI filled this in from your voice. Check, then save.', 10, GRN, 700)
rect(x + 36, y0 + 406, 310, 62, '#fff', LINE, 8); text(x + 46, y0 + 424, 'Notes', 10, INK, 700); bars(x + 46, y0 + 432, 290, 2); text(x + 46, y0 + 462, 'Promised: …   Next: …', 9.5, GREY)
btn(x + 36, y0 + 486, 310, 44, 'Complete Visit  ✓', INK, INK, '#fff', 13, 700, 10)
note(0, 0, 'Speak the visit in Tamil, Malayalam, Hindi or English', x + 32, y0 + 336)
note(0, 0, 'AI fills notes, products, promise; the rep confirms', x + 34, y0 + 404)

# ================= 4 MANAGER
CUR[0] = 3
x = XS[3]
rect(x, y0, PH_W, 50, PANEL, 'none', 22); rect(x, y0 + 30, PH_W, 20, PANEL, 'none', 0)
text(x + 16, y0 + 31, '≡', 20, INK, 700); rect(x + 48, y0 + 14, 22, 22, ORG, 'none', 6); text(x + 80, y0 + 31, 'Prezo', 15, INK, 700)
text(x + 16, y0 + 80, 'Prep results (AI)', 17, INK, 700); text(x + 16, y0 + 98, 'Which talk-card angles reps use, and how doctors respond.', 10, GREY)
rect(x + 16, y0 + 108, PH_W - 32, 128, '#fff', LINE, 10); text(x + 28, y0 + 128, 'Angles used', 11, INK, 700)
for j, (lab, wd, c) in enumerate([('Academic', 190, BLUE), ('Personal', 150, '#8AB4F8'), ('Local', 110, BLUE), ('News', 170, '#8AB4F8'), ('Moment', 80, BLUE)]):
    text(x + 28, y0 + 150 + j * 17, lab, 10, GREY); rect(x + 92, y0 + 141 + j * 17, wd, 10, c, 'none', 5)
rect(x + 16, y0 + 246, PH_W - 32, 86, '#fff', LINE, 10); text(x + 28, y0 + 266, 'Commitment rate', 11, INK, 700)
text(x + 28, y0 + 288, 'Visits with value shared', 10, GREY); text(x + 340, y0 + 288, 'count  ·  committed  ·  %', 9, GREY, 400, 'end'); line(x + 28, y0 + 296, x + 362, y0 + 296)
text(x + 28, y0 + 316, 'Product only', 10, GREY); text(x + 340, y0 + 316, 'count  ·  committed  ·  %', 9, GREY, 400, 'end')
rect(x + 16, y0 + 342, PH_W - 32, 106, '#fff', LINE, 10); text(x + 28, y0 + 362, 'Open signals about doctors', 11, INK, 700)
for j, (n, t) in enumerate([('Dr. NAME', 'new clinic'), ('Dr. NAME', 'conference'), ('Dr. NAME', 'concern')]):
    text(x + 28, y0 + 384 + j * 20, n, 10.5, INK, 700); btn(x + 108, y0 + 372 + j * 20, 62, 16, t, LBLUE, 'none', BLUE, 8.5, 700, 8); text(x + 340, y0 + 384 + j * 20, 'rep name', 9.5, GREY, 400, 'end')
rect(x + 16, y0 + 458, PH_W - 32, 78, '#fff', LINE, 10); text(x + 28, y0 + 478, 'Stalled doctors (3+ visits, no commitment)', 11, INK, 700); bars(x + 28, y0 + 490, 330, 3)
note(0, 0, 'Angles used and how doctors responded', x + 24, y0 + 112)
note(0, 0, 'Value shared vs product-only commitment', x + 22, y0 + 250)

# captions and legend
caps = ['Prep button on every doctor. One tap opens the AI talk card.', 'Where you left off, language switch, Listen, exact links.', 'Speak the visit. AI fills the form. The rep confirms.', 'Managers see what works and who is stalled.']
for i, x in enumerate(XS):
    text(x, PH_Y + PH_H + 38, caps[i], 12, INK, 700)
    for j, lab in enumerate(LEG[i]):
        yy = PH_Y + PH_H + 62 + j * 32
        add(f'<circle cx="{x+9}" cy="{yy-4}" r="9" fill="{ORG}"/>'); text(x + 9, yy, str(j + 1), 10.5, '#fff', 800, 'middle')
        words = lab.split(' '); l1 = ''; l2 = ''
        for w_ in words:
            if len(l1) + len(w_) < 46 and not l2: l1 += w_ + ' '
            else: l2 += w_ + ' '
        text(x + 26, yy, l1.strip(), 11, GREY, 500)
        if l2: text(x + 26, yy + 14, l2.strip(), 11, GREY, 500)
add('</svg>')
open('prezo_wireframes.svg', 'w').write('\n'.join(out))
print('svg written', len('\n'.join(out)))
