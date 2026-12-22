# Zoe Bible website

Install and run from this folder.

```sh
npm ci
npm run dev
npm run build
npm run preview
```

Astro writes the static site to `dist/`. Pages live in `src/pages/` and use the shared layout in `src/layouts/`. Edit navigation and external links in `src/site.ts`. Set `PUBLIC_ZOE_ANDROID_PUBLIC=true` in the build environment after checking that the Google Play listing is publicly available. Set Astro's `site` option to the public origin before deployment so social previews use the public URL.
