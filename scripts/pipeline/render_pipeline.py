"""Render a conceptual GAP3D pipeline animation using exact paper image panels.

The camera and occupancy panels are displayed crops from Fig. 3 of the final
paper. Intermediate feature geometry and time progression are illustrative.
No prediction pixels are synthesized, repainted, or geometrically warped.
All highlighted positions stay fixed. Animation reveals feature support,
one selected column, and a height-conditioned feature combination; it does
not represent object motion, an inference timer, or particle transport.
Run: python render_pipeline.py --stills | --video
"""
from pathlib import Path
import argparse
import subprocess
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
W, H, FPS, DURATION = 1920, 608, 24, 8
S = 2
INK = (24, 38, 53)
MUTED = (100, 113, 126)
RULE = (222, 229, 234)
COLORS = [(32, 135, 98), (44, 111, 179), (203, 137, 36), (183, 77, 84)]
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
FONTS = {}


def font(size, bold=False):
    key = (size, bold)
    if key not in FONTS:
        FONTS[key] = ImageFont.truetype(BOLD if bold else FONT, int(size*S))
    return FONTS[key]


def blend(c, a):
    return tuple(round(255*(1-a)+v*a) for v in c)


def smooth(v):
    v = max(0., min(1., float(v)))
    return v*v*(3-2*v)


def amount(t, start, length=.5):
    return smooth((t-start)/length)


PAPER = Image.open(ROOT/'assets/paper-image-27.png').convert('RGB')
CAMERA_BOXES = [(26, 3, 762, 315), (764, 3, 1498, 315), (1500, 3, 2235, 315)]
CAMERA_IMAGES = [PAPER.crop(b) for b in CAMERA_BOXES]
PREDICTION = PAPER.crop((1500, 423, 2235, 839))


class Canvas:
    def __init__(self):
        self.im = Image.new('RGB', (W*S, H*S), 'white')
        self.d = ImageDraw.Draw(self.im)

    def text(self, xy, text, size=24, color=INK, bold=False, anchor='la'):
        x,y=xy
        self.d.text((x*S,y*S),text,font=font(size,bold),fill=color,anchor=anchor)

    def line(self, pts, color=RULE, width=1):
        self.d.line([(int(x*S),int(y*S)) for x,y in pts],fill=color,width=max(1,int(width*S)),joint='curve')

    def circle(self, xy, radius=4, color=INK, outline=None, width=1):
        x,y=xy
        self.d.ellipse(((x-radius)*S,(y-radius)*S,(x+radius)*S,(y+radius)*S),fill=color,outline=outline,width=int(width*S))

    def rect(self, box, color, outline=None, width=1):
        self.d.rectangle(tuple(int(v*S) for v in box),fill=color,outline=outline,width=int(width*S))

    def poly(self, pts, color, outline=None, width=1):
        p=[(int(x*S),int(y*S)) for x,y in pts]
        self.d.polygon(p,fill=color)
        if outline:self.d.line(p+[p[0]],fill=outline,width=max(1,int(width*S)),joint='curve')

    def picture(self, image, box, opacity=1.):
        x,y,w,h=box
        im=image.resize((int(w*S),int(h*S)),Image.Resampling.LANCZOS)
        if opacity<1: im=Image.blend(Image.new('RGB',im.size,'white'),im,opacity)
        self.im.paste(im,(int(x*S),int(y*S)))

    def arrow(self,x0,x1,y,progress=0):
        self.line([(x0,y),(x1,y)],blend(INK,.22+.45*progress),2)
        self.poly([(x1,y),(x1-9,y-5),(x1-9,y+5)],blend(INK,.22+.45*progress))

    def finish(self):
        return self.im.resize((W,H),Image.Resampling.LANCZOS)


GRID_CELLS = 16
# Use the common, unobstructed part of Fig. 3(f1–f4), below the title boxes.
# Coordinates are pixels in the original paper graphic. v increases toward the ego vehicle.
MAP_LEFT = (466, 880, 1295, 1710)
MAP_Y = (918, 1228)
BAR_TOP, BAR_BOTTOM, BAR_X = 852, 1237, 2108


def paper_height_fields():
    """Read contour bands on the printed color scale and average them onto a shared lattice."""
    rgb = np.asarray(PAPER)
    column = rgb[BAR_TOP:BAR_BOTTOM + 1, BAR_X]
    colors, counts = np.unique(column, axis=0, return_counts=True)
    bands = []
    for color in colors[counts >= 6]:  # Ignore antialiasing at band boundaries.
        rows = np.flatnonzero(np.all(column == color, axis=1))
        bands.append((color, 1.0 - rows.mean() / (BAR_BOTTOM - BAR_TOP)))

    fields = []
    size = (GRID_CELLS + 1, GRID_CELLS + 1)
    for left in MAP_LEFT:
        area = rgb[MAP_Y[0]:MAP_Y[1], left + 5:left + 380]
        sums = np.zeros(area.shape[:2], dtype=np.float32)
        valid = np.zeros_like(sums)
        for color, height in bands:
            mask = np.all(area == color, axis=-1)
            sums[mask] = height
            valid[mask] = 1
        # The ratio excludes contour ink and text instead of treating them as heights.
        total = np.asarray(Image.fromarray(sums).resize(size, Image.Resampling.BOX))
        coverage = np.asarray(Image.fromarray(valid).resize(size, Image.Resampling.BOX))
        if coverage.min() < .3:
            raise ValueError("Insufficient height-map colors in a mesh cell")
        # Smooth one mesh cell across the printed contour-band steps.
        field = total / coverage
        for axis in (0, 1):
            pad = [(0, 0), (0, 0)]
            pad[axis] = (1, 1)
            padded = np.pad(field, pad, mode='edge')
            field = np.apply_along_axis(lambda a: np.convolve(a, [.25, .5, .25], 'valid'), axis, padded)
        fields.append(field)
    fields = np.stack(fields)  # [plane, v, u], normalized to the common vertical extent.
    if np.any(np.diff(fields, axis=0) <= 0):
        raise ValueError("The four sampled height fields must stay vertically ordered")
    return fields


FIELDS = paper_height_fields()
COLUMN_U, COLUMN_V = 12, 13
CENTERS = FIELDS[:, COLUMN_V, COLUMN_U].astype(float)
SPREADS = np.array([.10, .115, .13, .105])


def project(u, v, z):
    return (644 + (u-v)*200, 534 + (u+v-1)*42 - z*457)


def mesh(c, k, emphasis):
    color = COLORS[k]
    heights = FIELDS[k]
    n = GRID_CELLS
    grid = [[project(i/n, j/n, heights[j, i]) for i in range(n+1)] for j in range(n+1)]
    ink = blend(color, .72 + .16*emphasis)
    rim = blend(color, .96)
    for depth in range(2*n-1):
        for j in range(max(0, depth-n+1), min(n-1, depth)+1):
            i = depth-j
            corners = [grid[j][i], grid[j][i+1], grid[j+1][i+1], grid[j+1][i]]
            slope = n * (heights[j+1, i+1] - heights[j, i])
            shade = float(np.clip(.54 + .17*emphasis + .13*slope, .40, .84))
            c.poly(corners, blend(color, shade), ink, .9)
            for boundary, a, b in ((j == 0, 0, 1), (i == n-1, 1, 2),
                                   (j == n-1, 2, 3), (i == 0, 3, 0)):
                if boundary:
                    c.line([corners[a], corners[b]], rim, 2)
    x, y = grid[-1][0]
    c.text((x-10, y-9), f'P{k+1}', 21, color, True, anchor='ra')


def heading(c, x, title):
    c.text((x, 32), title, 31, INK, True, anchor='ma')


def draw_images(c):
    for i, image in enumerate(CAMERA_IMAGES):
        c.picture(image, (26, 96 + i*139, 302, 128))
    c.text((177, 536), 'Three surround-camera views', 20, MUTED, anchor='ma')


def draw_planes(c, t):
    for u in np.linspace(0, 1, 9):
        c.line([project(u, 0, .15), project(u, 1, .15)], RULE, 1)
    for v in np.linspace(0, 1, 9):
        c.line([project(0, v, .15), project(1, v, .15)], RULE, 1)
    for k in range(4):
        mesh(c, k, amount(t, .25 + k*.35, .50))
    pts = [project(COLUMN_U/GRID_CELLS, COLUMN_V/GRID_CELLS, z) for z in CENTERS]
    highlight = .54 + .46*amount(t, 1.8, .6)
    c.line(pts, 'white', 7)
    c.line(pts, blend(INK, highlight), 2.5)
    for k, pt in enumerate(pts):
        c.circle(pt, 6.5, COLORS[k], outline='white', width=2)
    c.text((644, 522), 'Four learned heights at one (x, y)', 22, INK, anchor='ma')
    c.text((644, 555), 'Each grid location has its own heights.', 20, MUTED, anchor='ma')


def weights(z):
    raw = np.exp(-.5*((np.asarray(z)[..., None]-CENTERS)/SPREADS)**2)
    return raw / raw.sum(axis=-1, keepdims=True)


def draw_splatting(c, t):
    left, right, top, bottom = 1017, 1209, 116, 459
    def y(z):
        return bottom - z*(bottom-top)
    reveal = amount(t, 2.3, 1.2)
    c.text((left, 83), 'Height', 19, MUTED, anchor='ma')
    c.line([(left, top), (left, bottom), (right, bottom)], MUTED, 1.4)
    zs = np.linspace(0, 1, 160)
    for k, curve in enumerate(weights(zs).T):
        color = COLORS[k]
        c.circle((left, y(CENTERS[k])), 5.2, color, outline='white', width=1)
        c.text((left-13, y(CENTERS[k])-11), f'P{k+1}', 20, color, True, anchor='ra')
        points = [(left + w*(right-left), y(z)) for z, w in zip(zs, curve)]
        c.line(points, blend(color, .67+.33*reveal), 3.0)
    c.text((left, bottom+6), '0', 17, MUTED, anchor='ma')
    c.text((right, bottom+6), '1', 17, MUTED, anchor='ma')
    c.text(((left+right)/2, bottom+33), 'Plane weight', 20, INK, anchor='ma')

    bins, selected = 22, 10
    dz = (bottom-top)/bins
    zq = (selected+.5)/bins
    column_left, column_right = 1316, 1391
    mix = amount(t, 3.7, .85)
    fill = amount(t, 4.6, 1.15)
    for j in range(bins):
        z = (j+.5)/bins
        rgb = tuple(np.rint(weights(z) @ np.asarray(COLORS)).astype(int))
        opacity = .53+.44*(mix if j == selected else fill)
        c.rect((column_left, y(z)-dz/2, column_right, y(z)+dz/2-1.4), blend(rgb, opacity))
    yy = y(zq)
    c.line([(left, yy), (right+8, yy)], blend(INK, .39+.27*mix), 1.5)
    for k, w in enumerate(weights(zq)):
        c.circle((left+w*(right-left), yy), 4.3, COLORS[k], outline='white', width=1)
    c.arrow(right+16, column_left-11, yy, .38+.62*mix)
    c.rect((column_left-3, yy-dz/2-2, column_right+3, yy+dz/2+1), None, blend(INK, .62+.38*mix), 2)
    c.text(((column_left+column_right)/2, bottom+33), 'Voxel features', 20, INK, anchor='ma')
    c.text((1195, 553), 'Weights depend on plane height and spread.', 20, MUTED, anchor='ma')


def draw_output(c, t):
    c.picture(PREDICTION, (1485, 169, 405, 229), .86+.14*amount(t, 5.7, .7))
    c.text((1688, 536), 'Predicted voxel classes', 21, INK, anchor='ma')


def frame(t):
    c = Canvas()
    for x, title in [(177, 'Camera images'), (644, 'Adaptive planes'),
                     (1192, 'Geometry-aware splatting'), (1688, 'Semantic occupancy')]:
        heading(c, x, title)
    # Emphasis returns smoothly to the initial state at the loop boundary.
    phase = min(t, max(0, (DURATION-t)*6))
    draw_images(c)
    draw_planes(c, phase)
    draw_splatting(c, phase)
    draw_output(c, phase)
    for left, right, start in [(346, 392, .2), (865, 933, 2.3), (1422, 1468, 5.7)]:
        c.arrow(left, right, 292, .4 + .6*amount(phase, start))
    return c.finish()


def stills():
    for t in (0,2,4,6):
        p=ROOT/f'keyframe-{t:02d}.png'
        frame(t).save(p)
        print(p,flush=True)
    poster = frame(6.5)
    poster.thumbnail((1440, 456), Image.Resampling.LANCZOS)
    poster.save(ROOT/'gap3d-pipeline-poster.png', optimize=True)
    thumb=[]
    for t in (0,2,4,6):
        im=Image.open(ROOT/f'keyframe-{t:02d}.png')
        im.thumbnail((W//2,H//2))
        thumb.append(im)
    montage=Image.new('RGB',(W,H),'white')
    for i,im in enumerate(thumb):montage.paste(im,((i%2)*(W//2),(i//2)*(H//2)))
    montage.save(ROOT/'keyframe-montage.png')


def video():
    path=ROOT/'gap3d-pipeline.mp4'
    cmd=['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24',
         '-s',f'{W}x{H}','-r',str(FPS),'-i','-','-an','-c:v','libx264',
         '-preset','medium','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',str(path)]
    proc=subprocess.Popen(cmd,stdin=subprocess.PIPE)
    try:
        for i in range(FPS*DURATION):
            proc.stdin.write(frame(i/FPS).tobytes())
            if i%48==0:print(f'Rendered {i}/{FPS*DURATION} frames',flush=True)
        proc.stdin.close()
        if proc.wait():raise RuntimeError('ffmpeg failed')
    finally:
        if proc.poll() is None:proc.kill()
    print(path,flush=True)
    print(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=width,height,codec_name,r_frame_rate:format=duration,size','-of','json',str(path)],text=True))


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--stills',action='store_true')
    p.add_argument('--video',action='store_true')
    args=p.parse_args()
    if args.stills or not args.video:stills()
    if args.video:video()
