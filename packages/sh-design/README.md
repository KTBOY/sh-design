# sh-design

> Vue 3 components for image galleries, virtualized feeds and interactive dashboards.

📖 **[Documentation & Live Demos](https://ktboy.github.io/sh-design/)**

## Installation

> Requires Vue `>= 3.2`.

```bash
npm install sh-design
# or
pnpm add sh-design
```

## Usage

### Full registration

```ts
import { createApp } from 'vue'
import ShDesign from 'sh-design'
import 'sh-design/dist/style.css'
import App from './App.vue'

createApp(App).use(ShDesign).mount('#app')
```

### On-demand import

```vue
<script setup lang="ts">
import { ShLazyImage } from 'sh-design'
import 'sh-design/dist/style.css'
</script>

<template>
  <ShLazyImage src="https://picsum.photos/400/300" style="width: 200px; height: 140px" />
</template>
```

### Individual entry points

Each component also has a default export and a standalone stylesheet. Use the matching
slug (`lazy-image`, `image-viewer`, `seamless-scroll`, `skeleton`, `waterfall` or `config-provider`).

```ts
import ShSkeleton, { vSkeleton } from 'sh-design/skeleton'
import 'sh-design/skeleton/style.css'
```

The waterfall stylesheet includes its image and viewer dependencies. Existing root imports
and both full stylesheet paths (`sh-design/style.css` and `sh-design/dist/style.css`) remain available.

### Open an image gallery

Use the `preview` prop on `ShLazyImage` to enlarge a single image. To open a shared gallery
from a toolbar or a list, control [ShImageViewer](https://ktboy.github.io/sh-design/components/image-viewer)
with `v-model`. Replace the sample paths with your own image URLs.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import ShImageViewer from 'sh-design/image-viewer'
import 'sh-design/image-viewer/style.css'

const visible = ref(false)
const urls = ['/photos/front.webp', '/photos/back.webp']
</script>

<template>
  <button type="button" aria-haspopup="dialog" @click="visible = true">View photos</button>
  <ShImageViewer v-model="visible" :url-list="urls" alt="Product photo" />
</template>
```

The root and component entries both export `ImageViewerPublicProps`, `ImageViewerInstance`
and `ImageViewerPayload`. The `switch` and `close` events include the active `index` and `url`.
Setting the model to `false` directly does not emit `close`.

### Optional themes and translations

Wrap a subtree in [ShConfigProvider](https://ktboy.github.io/sh-design/components/config-provider)
to set the theme, locale, messages or `--sh-` CSS variables. Nested providers inherit the
parent configuration. Explicit component props take precedence. Without a provider, components
keep their default Chinese messages and existing colors.

```vue
<script setup lang="ts">
import ShConfigProvider from 'sh-design/config-provider'
import 'sh-design/config-provider/style.css'
import ShWaterfall from 'sh-design/waterfall'
import 'sh-design/waterfall/style.css'
</script>

<template>
  <ShConfigProvider theme="dark" locale="en-US" :messages="{ empty: 'No photos yet' }">
    <div style="background: var(--sh-color-bg)">
      <ShWaterfall :items="[]" finished scroller="window" />
    </div>
  </ShConfigProvider>
</template>
```

## Components

| Component          | Description                                                                          |
| ------------------ | ------------------------------------------------------------------------------------ |
| `ShLazyImage`      | Lazy-loaded image with skeleton, fade-in, error fallback, custom loader and polling.  |
| `ShImageViewer`    | Controlled fullscreen gallery with keyboard navigation, zoom, rotation and panning. |
| `ShSeamlessScroll` | High-performance seamless marquee: 4 directions, hover pause, wheel and step scroll.  |
| `ShSkeleton`       | Loading placeholders, template slots and the `vSkeleton` directive. |
| `ShWaterfall`      | Virtualized waterfall / grid with paged loading and jitter-free reserved card height. |
| `ShConfigProvider` | Scoped themes, English and Chinese messages, and CSS variable overrides. |

## License

[MIT](https://github.com/KTBOY/sh-design/blob/main/LICENSE) © shukezlc
