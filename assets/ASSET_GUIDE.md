# GAP3D website media

## Overview

- `assets/video/gap3d-pipeline.mp4`
- `assets/video/gap3d-pipeline-poster.png`

The overview uses the paper's camera images and occupancy prediction. Its
intermediate geometry and timing are illustrative. Native playback controls
and reduced-motion preferences are supported.

## Scene results

Upload each scene's video and poster to `assets/scenes/<scene_name>/` as
`<scene_name>.mp4` and `<scene_name>-poster.webp`. Register only uploaded
scenes in `assets/scenes/scenes.json`. Scene IDs have the form `scene-0268`.
The scene picker and arrows follow ascending scene numbers.

The five current clips use ground-truth occupancy context, 4.5× vertical aspect,
and one height map per learned plane in each main video. Include the height map
for each plane when exporting a new scene. Use the actual export manifest to update the
following registry settings when replacing the media:

| Website field | Manifest source |
| --- | --- |
| `verticalExaggeration` | `plane_display.vertical_exaggeration` |
| `occupiedVoxelContext` | `plane_display.occupied_voxel_context` |
| `contextSource` | `plane_display.context_source` (`gt`, `prediction`, or `none`) |
| `heightFieldsIncluded` | Verify the integrated height-map strip in the export |

The legacy separate height-field link is shown only when
`heightFieldsIncluded` is explicitly false. Remove that flag or set it true
after confirming the new combined video. If context is GT, it is used only
for visualization; model predictions and learned planes are unchanged.
Do not label a prediction-context export as GT.

Exports originate from `tools/export_website_video.py` in the implementation
repository. Its default output directory is
`<exp_dir>/website_exports/<scene_name>/`; `--load_ema` reads EMA predictions.
The exporter does not run inference. Keep raw caches, checkpoint paths, and
the local video manifest out of this public repository.

