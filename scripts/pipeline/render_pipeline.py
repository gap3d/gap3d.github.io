"""Render a conceptual GAP3D pipeline animation using exact paper image panels.

The camera and occupancy panels are displayed crops from Fig. 3 of the final
paper. Intermediate feature geometry and time progression are illustrative.
No prediction pixels are synthesized, repainted, or geometrically warped.
The marked BEV cell supplies the four features for the illustrated voxel column. The curves show Gaussian affinities.
Each voxel row shows the relative contributions to the weighted feature sum.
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
    n = GRID_CELLS
    u, v = COLUMN_U/n, COLUMN_V/n
    floor = .15
    # Sample positions are cell centers. Draw their boundaries half a step away.
    boundaries = (np.arange(n + 2) - .5) / n
    lo, hi = boundaries[0], boundaries[-1]
    for edge in boundaries:
        c.line([project(edge, lo, floor), project(edge, hi, floor)], RULE, .8)
        c.line([project(lo, edge, floor), project(hi, edge, floor)], RULE, .8)
    for k in range(4):
        mesh(c, k, amount(t, .25 + k*.35, .50))

    # Show the footprint and the same two vertical edges across all four surfaces.
    half = .5 / n
    corners = [(u-half, v-half), (u+half, v-half),
               (u+half, v+half), (u-half, v+half)]
    footprint = [project(x, y, floor) for x, y in corners]
    for side in (1, 3):
        x, y = corners[side]
        rail = [project(x, y, floor), project(x, y, CENTERS[-1])]
        c.line(rail, 'white', 3.6)
        c.line(rail, blend(INK, .72), 1.6)
    c.poly(footprint, INK, 'white', 1.1)
    points = [project(u, v, z) for z in CENTERS]
    for k, (z, point) in enumerate(zip(CENTERS, points)):
        ring = [project(x, y, z) for x, y in corners]
        c.poly(ring, COLORS[k], 'white', 1.8)
        c.line(ring + ring[:1], INK, 1.1)
        c.circle(point, 3.4, COLORS[k], outline='white', width=1)

    # Enlarged top view of the 5 x 5 neighborhood centered on the selected cell.
    left, top, pitch = 480, 522, 13
    mid_x, mid_y = left + 2.5*pitch, top + 2.5*pitch
    p = project(u, v, floor)
    c.line([p, (p[0], 510), (mid_x, 510), (mid_x, top)], MUTED, 1.5)
    c.rect((left, top, left + 5*pitch, top + 5*pitch), 'white')
    for i in range(6):
        c.line([(left+i*pitch, top), (left+i*pitch, top+5*pitch)], blend(MUTED, .6), 1.1)
        c.line([(left, top+i*pitch), (left+5*pitch, top+i*pitch)], blend(MUTED, .6), 1.1)
    c.rect((mid_x-pitch/2, mid_y-pitch/2, mid_x+pitch/2, mid_y+pitch/2), INK)
    c.text((562, 525), 'One BEV cell (u, v)', 22, INK, True)
    c.text((562, 556), 'Top view of the local grid', 19, MUTED)


def affinities(z):
    return np.exp(-.5*((np.asarray(z)[..., None]-CENTERS)/SPREADS)**2)


def weights(z):
    raw = affinities(z)
    return raw / raw.sum(axis=-1, keepdims=True)


# Occ3D-nuScenes uses 16 vertical bins. Hold each discrete reveal for seven frames.
VOXEL_BINS = 16
SPLAT_START_FRAME = 46
FRAMES_PER_BIN = 7
SPLAT_FINISH = (SPLAT_START_FRAME + VOXEL_BINS * FRAMES_PER_BIN) / FPS


def draw_splatting(c, t):
    left, right, top, bottom = 1013, 1198, 116, 459
    dz = (bottom-top)/VOXEL_BINS
    def y(z):
        return bottom - dz/2 - z*(bottom-top-dz)
    reveal = amount(t, 1.35, .55)
    c.text((left, 83), 'Height', 19, MUTED, anchor='ma')
    zs = np.linspace(0, 1, 220)
    curves = [[(left + float(a)*(right-left), y(z)) for z, a in zip(zs, profile)]
              for profile in affinities(zs).T]
    transparent_ink = ImageDraw.Draw(c.im, 'RGBA')
    for color, curve in zip(COLORS, curves):
        polygon = [(left, y(0)), *curve, (left, y(1))]
        transparent_ink.polygon([(round(x*S), round(h*S)) for x, h in polygon],
                                fill=(*color, 32))
    c.line([(left, top), (left, bottom), (right, bottom)], MUTED, 1.4)
    for k, points in enumerate(curves):
        color = COLORS[k]
        c.line(points, blend(color, .80 + .20*reveal), 3.0)
        c.circle((left, y(CENTERS[k])), 5.2, color, outline='white', width=1)
        c.text((left-13, y(CENTERS[k])-11), f'P{k+1}', 20, color, True, anchor='ra')
    c.text((left, bottom+6), '0', 17, MUTED, anchor='ma')
    c.text((right, bottom+6), '1', 17, MUTED, anchor='ma')
    c.text(((left+right)/2, bottom+33), 'Gaussian weight', 20, INK, anchor='ma')

    column_left, column_right = 1290, 1404
    step = (round(t*FPS) - SPLAT_START_FRAME) // FRAMES_PER_BIN
    c.rect((column_left, top, column_right, bottom), None, RULE, 1.3)
    for j in range(VOXEL_BINS):
        z = j / (VOXEL_BINS-1)
        upper = y(z) - dz/2
        if j <= step:
            # Keep the four feature contributions distinguishable within each row.
            # Use contiguous half-open pixel spans so neither overlaps nor gaps alter widths.
            x0, x1 = (column_left+1)*S, (column_right-1)*S
            limits = x0 + np.rint(np.r_[0, np.cumsum(weights(z))]*(x1-x0)).astype(int)
            for color, x_start, x_stop in zip(COLORS, limits[:-1], limits[1:]):
                if x_stop > x_start:
                    c.d.rectangle((int(x_start), round((upper+1)*S), int(x_stop)-1,
                                   round((upper+dz-1)*S)), fill=color)
        elif j > 0:
            c.line([(column_left, upper+dz), (column_right, upper+dz)], RULE, .8)

    if 0 <= step < VOXEL_BINS:
        z = step / (VOXEL_BINS-1)
        yy = y(z)
        c.line([(left, yy), (right+8, yy)], blend(INK, .64), 1.5)
        for k, w in enumerate(affinities(z)):
            c.circle((left+w*(right-left), yy), 4.3, COLORS[k], outline='white', width=1)
        c.arrow(right+16, column_left-11, yy, 1.)
        c.rect((column_left-3, yy-dz/2-1, column_right+3, yy+dz/2+1), None, INK, 1.8)
    c.text(((column_left+column_right)/2, bottom+33), 'Voxel column at (u, v)', 20, INK, anchor='ma')
    c.text((1195, 553), 'Segment width shows each plane’s normalized weight.', 20, MUTED, anchor='ma')


def draw_output(c, t):
    c.picture(PREDICTION, (1485, 169, 405, 229), .86+.14*amount(t, SPLAT_FINISH, .55))
    c.text((1688, 536), 'Predicted voxel classes', 21, INK, anchor='ma')


def frame(t):
    c = Canvas()
    for x, title in [(177, 'Camera images'), (644, 'Adaptive planes'),
                     (1192, 'Geometry-aware splatting'), (1688, 'Semantic occupancy')]:
        heading(c, x, title)
    draw_images(c)
    draw_planes(c, t)
    draw_splatting(c, t)
    draw_output(c, t)
    for left, right, start in [(346, 392, .2), (865, 933, 1.35), (1422, 1468, SPLAT_FINISH)]:
        c.arrow(left, right, 292, .4 + .6*amount(t, start))
    return c.finish()


def stills():
    for t in (0,3,5,7):
        p=ROOT/f'keyframe-{t:02d}.png'
        frame(t).save(p)
        print(p,flush=True)
    poster = frame((SPLAT_START_FRAME + 8*FRAMES_PER_BIN + 3)/FPS)
    poster.thumbnail((1440, 456), Image.Resampling.LANCZOS)
    poster.save(ROOT/'gap3d-pipeline-poster.png', optimize=True)
    thumb=[]
    for t in (0,3,5,7):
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
