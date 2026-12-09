# GAP3D website media assets

The site automatically replaces media placeholders when files are present at the paths below. No HTML edits are required for the standard assets.

## Main teaser (already uploaded)

- assets/fig2_framework.webp — user-provided, full-width GAP3D method visualization shown directly beneath the paper title.

## Paper figures (already extracted from the final RA-L PDF)

- assets/method.webp — alternate/cropped method overview (not shown by default; main framework is the teaser)
- assets/qualitative.webp — paper qualitative comparison
- assets/efficiency.webp — accuracy–efficiency sweep
- assets/motivation.webp — original Figure 1 (not used as the website's hero)

These files were not part of the existing public repository at the time of redesign; upload from the locally prepared figure archive.

## Recorded paper presentation

- assets/video/presentation.mp4
- assets/video/presentation-poster.webp (optional)

The presentation slot uses a same-origin MP4 player. It appears when the MP4 is uploaded. To embed a YouTube video instead, replace the presentation video element with a YouTube iframe.

## Scene-specific exported media

Create the following directory and upload its files:

    assets/scenes/scene-0268/
      cameras.webp
      gt.webp
      gap3d.webp
      adaptive_planes.webp
      height_fields.webp
      cross_section.webp
      vertical_distributions.webp  (optional if spreads are not cached)
      demo.mp4
      poster.webp
      manifest.json                 (optional)
      video_manifest.json           (optional)

The exporters are in the separate private implementation repo:

    tools/export_website_scene.py
    tools/export_website_video.py

Their default target scene is scene-0268. Cached occupancy and adaptive plane fields are used whenever available; the scene exporter can opt into inference for missing plane fields via --infer_missing_planes. The exported video uses cached predictions/fields and does not perform inference.

Do not upload raw training samples, checkpoints, or experimental cache files to the Pages repository.
