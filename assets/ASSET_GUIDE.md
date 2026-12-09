# GAP3D website media assets

## Animated overview

- `assets/video/gap3d-pipeline.mp4` — the 12-second overall pipeline animation.
- `assets/video/gap3d-pipeline-poster.png` — its static poster.

The overview plays muted and loops with native playback controls. It pauses for
visitors who prefer reduced motion. The animation uses the paper's input and
prediction images; its intermediate graphics and timing are illustrative.

## Framework and paper figures

- `assets/fig2_framework.webp` — the supplied framework figure.
- `assets/qualitative.webp` — qualitative comparison from the paper.
- `assets/efficiency.webp` — accuracy–efficiency sweep from the paper.

## Add a scene

Keep each exported scene in its own directory. The video and poster use the scene ID:

```text
assets/scenes/scene-0268/
  scene-0268.mp4
  scene-0268-poster.webp
  cameras.webp
  gt.webp
  gap3d.webp
  adaptive_planes.webp
  height_fields.webp
  cross_section.webp
  vertical_distributions.webp
  manifest.json
  video_manifest.json
```

The MP4 is sufficient for the scene player. The poster and still images are optional;
the gallery shows available images for the selected scene. `vertical_distributions.webp`
requires the learned Gaussian spreads. The JSON manifests preserve export metadata.

Register each uploaded scene in `assets/scenes/scenes.json`:

```json
{
  "scenes": [
    { "id": "scene-0268", "label": "scene-0268" }
  ]
}
```

Add another object with its actual scene ID after uploading that scene's directory.
IDs must have the form `scene-` followed by four digits. Labels are optional display
text; the ID determines filenames. Keep the same order as the desired selector order.
No HTML or JavaScript edits are needed when adding more scenes.

A registered scene becomes selectable when its named video or `cameras.webp` is
available. Entries with no media remain hidden. With two or more available scenes,
the selector switches the player and all scene-specific image panels together.
With one scene, the gallery displays its label without a selector.

The exporters live in the implementation repository:

- `tools/export_website_scene.py`
- `tools/export_website_video.py`

Their default output is `<exp_dir>/website_exports/<scene_name>/`. Copy the exported
scene directory into this repository's `assets/scenes/`, then update the registry.
The exporters use existing predictions from `preds_ema` when `--load_ema` is set.
The video exporter performs no inference. Static export can recover missing plane
fields or spreads when `--infer_missing_planes` is explicitly requested.

If an older export is named `demo.mp4` and `poster.webp`, rename those files to
`<scene_name>.mp4` and `<scene_name>-poster.webp` before uploading. Rendered pixels
do not need to be regenerated for this filename change.

Upload only the rendered website assets and manifests. Keep checkpoints and raw
experimental caches in the implementation repository's experiment directory.

## Presentation

The narrated presentation section is currently removed. It can be added when the
recording is ready; scene visualizations are independent of that presentation.
