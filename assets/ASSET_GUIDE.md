# GAP3D website media

## Overview

- `assets/video/gap3d-pipeline.mp4`
- `assets/video/gap3d-pipeline-poster.png`

The overview uses the paper's camera images and occupancy prediction. Its
intermediate geometry and animation timing illustrate the method. Native controls
allow pausing; reduced-motion preferences disable automatic playback and looping.

The exact paper framework, `assets/fig2_framework.webp`, is available under
**Method details**. The page does not show empty slots for missing figures.

## Scene results

Place each scene's rendered media in its own directory:

```text
assets/scenes/scene-0268/scene-0268.mp4
assets/scenes/scene-0268/scene-0268-poster.webp
assets/scenes/scene-0268/scene-0268-height-fields.mp4
assets/scenes/scene-0268/scene-0268-height-fields-poster.webp
```

The scene ID determines the filenames. Register uploaded scenes in
`assets/scenes/scenes.json`:

```json
{
  "scenes": [
    { "id": "scene-0268", "label": "scene-0268", "verticalExaggeration": 3, "occupiedVoxelContext": true },
    { "id": "scene-0103", "label": "scene-0103", "verticalExaggeration": 3, "occupiedVoxelContext": true }
  ]
}
```

IDs must be `scene-` followed by four digits; labels are optional.
`verticalExaggeration` sets the caption for the plane view. Omit it if the scale is
unspecified. `occupiedVoxelContext` controls the sentence describing gray predicted
occupied voxel centers; only the explicit value `true` shows that sentence. Missing
or `false` means the caption describes planes alone, matching the new exporter's
default. The current two uploaded videos use 3× vertical exaggeration and contain
gray voxel context, so both values are explicitly recorded above.

When registering a new export, copy only these display settings from the local
`video_manifest.json` into the website registry:

| Website registry field | Export manifest field |
| --- | --- |
| `verticalExaggeration` | `plane_display.vertical_exaggeration` |
| `occupiedVoxelContext` | `plane_display.occupied_voxel_context` |

For legacy manifests, use the top-level `vertical_exaggeration` when present. If
legacy display metadata is missing, check the export settings; do not assume the
latest exporter defaults describe an older video. The new exporter adds gray
context only when `--show_occupancy_context` is used. Update registry metadata when
replacing a scene video so its caption continues to match the rendering.

Registry order
sets selector order. Only register videos that have been uploaded. No JavaScript
changes are required to add a scene. The first two scenes also appear in the HTML
for a usable fallback if the registry request fails. The first video can play
without JavaScript.

The player uses native controls and starts paused. Selecting a new scene resumes
playback if the previous scene was playing, except when reduced motion is requested.
The **Open video** link follows the selected scene and opens the full-size media.
The collapsed **Plane height fields** panel loads its separate video only when
opened. Closing it stops playback and releases its source. Scene selection updates
both players; the height-field player starts paused when opened or switched.

The supplied videos contain real cached occupancy predictions and learned plane
heights. Colored wireframes denote planes. When occupancy context is enabled,
gray points denote predicted occupied voxel centers. The caption describes the
content and vertical aspect configured for each scene in the registry.

Exports originate from `tools/export_website_video.py` in the implementation
repository. Its default output directory is
`<exp_dir>/website_exports/<scene_name>/`, and `--load_ema` reads `preds_ema`.
The video export does not perform inference. Preserve `video_manifest.json`
locally with the experiment outputs for frame IDs and cache provenance. Export
manifests are not used or published by this website.

Older `demo.mp4` and `poster.webp` exports may be renamed to the scene-specific
filenames without rerendering. Keep raw caches and checkpoints outside the website.
