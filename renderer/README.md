# PMH Remotion Renderer

Server-side renderer for `pmh.motion-plan.v1`.

The Personal Motion Hub backend supplies:

- a structured motion plan
- a local font placed under `public/render-assets/<job>/`
- an optional local sound cue

Remotion resolves the plan dimensions, duration and FPS with `calculateMetadata`, renders every scene deterministically, and encodes H.264/AAC MP4.

```bash
npm install --ignore-scripts
npm run compositions
npm run render -- /absolute/path/to/props.json /absolute/path/to/output.mp4
```

`scripts/render.mjs` is a lightweight local entry point; the Personal Motion Hub backend calls the Remotion CLI directly so it can report prepare, bundle, render and finalize stages.

Remotion uses its own license. Review its commercial terms before distributing generated work.
