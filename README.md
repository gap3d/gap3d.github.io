# GAP3D

**Geometry-Aware Adaptive Planar Representations for 3D Occupancy Prediction**

Hongjung Lee, Jaegoo Choy, Howoong Jun, Jeongwoo Oh, and Songhwai Oh

IEEE Robotics and Automation Letters (RA-L), vol. 12, no. 1, pp. 518–525, January 2027.

**[Project website](https://gap3d.github.io/)** | [Paper (IEEE Xplore)](https://doi.org/10.1109/LRA.2026.3752257)

This repository hosts the official GAP3D project website.

The page presents the animated overview, scene results, benchmark results, and
citation. The gallery shows one scene at a time, with previous/next arrows and a button for each published scene. All media
uses native playback controls, and motion preferences are respected.

## Scene visualizations

Upload each scene to `assets/scenes/<scene_name>/`, with the video named
`<scene_name>.mp4` and its poster `<scene_name>-poster.webp`. Add the scene ID
to `assets/scenes/scenes.json` to include it in the gallery. The first video works without JavaScript, and both
scene entries are available if the registry request fails. See [the media guide](assets/ASSET_GUIDE.md).

The current scene videos preserve the supplied predictions and frame timing.
Their panels were cropped with fixed bounds shared across both scenes and
rearranged using `scripts/reframe_scene_videos.py`. These earlier exports have separate height-field videos. New exports should include
the height maps in the main video, with display metadata updated in the registry.

## Overview animation source

`scripts/pipeline/render_pipeline.py` reproduces the explanatory animation from
the included paper figure. It requires Python with NumPy and Pillow, and FFmpeg.
The inputs and final occupancy are exact paper-image crops. Surface shapes approximate the four learned height maps in Fig. 3(f1–f4), sampled on a shared grid. The Gaussian spreads and timing are illustrative. The four panels connect camera images, learned plane heights at a selected horizontal location,
normalized splatting weights at that location, and the final semantic occupancy.

```bash
python scripts/pipeline/render_pipeline.py --stills --video
cp scripts/pipeline/gap3d-pipeline.mp4 assets/video/gap3d-pipeline.mp4
cp scripts/pipeline/gap3d-pipeline-poster.png assets/video/gap3d-pipeline-poster.png
```

## Citation

```bibtex
@article{lee2027gap3d,
    author  = {Lee, Hongjung and Choy, Jaegoo and Jun, Howoong and Oh, Jeongwoo and Oh, Songhwai},
    title   = {{GAP3D}: Geometry-Aware Adaptive Planar Representations for {3D} Occupancy Prediction},
    journal = {IEEE Robotics and Automation Letters},
    year    = {2027},
    volume  = {12},
    number  = {1},
    pages   = {518--525},
    month   = jan,
    doi     = {10.1109/LRA.2026.3752257}
}
```
