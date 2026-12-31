import { createSSRApp, h } from 'vue'
import { ShLazyImage, ShWaterfall } from 'sh-design'

// Identical render tree in Node and in the browser. The two native images
// finish loading before hydration to exercise cached success and error events.
export function fixture(events) {
  return createSSRApp(() =>
    h('section', [
      h(ShLazyImage, {
        src: '/image.svg',
        lazy: false,
        height: 60,
        onLoad: (event) => events.push(event.url)
      }),
      h(ShLazyImage, {
        src: '/broken.svg',
        height: 60,
        onError: () => events.push('error')
      }),
      h(
        ShWaterfall,
        {
          virtual: false,
          finished: true,
          items: [{ id: 17 }, { id: 23 }],
          style: { width: '240px', height: '170px' },
          onItemClick: ({ item }) => events.push(item.id)
        },
        { item: ({ item }) => h('span', 'SSR card ' + item.id) }
      )
    ])
  )
}
