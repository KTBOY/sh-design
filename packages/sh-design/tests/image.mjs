import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ShLazyImage } from 'sh-design'
import { computed, h, nextTick, ref, shallowRef } from 'vue'
import { byClass, createEnvironment } from './runtime.mjs'

function setup(context, options = {}) {
  const environment = createEnvironment()
  context.after(() => environment.dispose())
  const props = shallowRef(options)
  const loads = []
  const errors = []
  const mounted = environment.mount(() =>
    h(ShLazyImage, {
      ...props.value,
      onLoad(payload) {
        loads.push(payload.url)
        props.value.onLoad?.()
      },
      onError(payload) {
        errors.push(payload.error?.message)
        props.value.onError?.()
      }
    })
  )
  return {
    environment,
    ...mounted,
    props,
    loads,
    errors,
    images: () => byClass(mounted.root, 'sh-lazy-image__inner')
  }
}

async function flush() {
  await Promise.resolve()
  await nextTick()
}

test('an unstarted image rebinds rootMargin and starts immediately when lazy changes', async (context) => {
  const fixture = setup(context, { lazy: 'observer', src: '/first.jpg' })
  const [initial] = fixture.environment.intersections
  fixture.props.value = { lazy: 'observer', rootMargin: '600px', src: '/second.jpg' }
  await flush()
  assert.equal(initial.targets.size, 0)
  const updated = fixture.environment.intersections.at(-1)
  assert.equal(updated.options.rootMargin, '600px')
  assert.equal(updated.targets.size, 1)
  initial.notify()
  await flush()
  assert.deepEqual(fixture.images(), [])

  fixture.props.value = { lazy: false, rootMargin: '600px', src: '/latest.jpg' }
  await flush()
  assert.equal(updated.targets.size, 0)
  const [image] = fixture.images()
  assert.equal(image.props.src, '/latest.jpg')
  assert.equal(image.props.loading, 'eager')
  fixture.props.value = { lazy: true, src: '/latest.jpg' }
  await flush()
  assert.equal(fixture.images()[0], image)
  assert.equal(image.props.loading, 'lazy')
})

test('switching observer polling strategies keeps a single timer and the loaded image', async (context) => {
  context.mock.timers.enable({ apis: ['setInterval'] })
  let calls = 0
  const options = { loader: async () => String(++calls), pollInterval: 10 }
  const fixture = setup(context, options)
  await flush()
  const [image] = fixture.images()
  image.props.onLoad()
  fixture.props.value = { ...options, lazy: 'observer' }
  await flush()
  context.mock.timers.tick(20)
  assert.equal(calls, 1)
  const [initial] = fixture.environment.intersections
  initial.notify()
  fixture.props.value = { ...options, lazy: 'observer', rootMargin: '0px' }
  await flush()
  assert.equal(initial.targets.size, 0)
  context.mock.timers.tick(20)
  assert.equal(calls, 1)
  const current = fixture.environment.intersections.at(-1)
  current.notify(false)
  fixture.props.value = options
  await flush()
  assert.equal(current.targets.size, 0)
  assert.equal(fixture.images()[0], image)
  context.mock.timers.tick(10)
  assert.equal(calls, 2)
})

test('an empty loader URL reports one error and leaves the loading state', async (context) => {
  const fixture = setup(context, { loader: async () => '' })
  await flush()
  assert.equal(fixture.errors.length, 1)
  assert.deepEqual(fixture.images(), [])
  assert.equal(byClass(fixture.root, 'sh-lazy-image__error').length, 1)
  assert.equal(byClass(fixture.root, 'sh-lazy-image__placeholder').length, 0)
})

test('an empty poll result retains the previous image and allows the next poll', async (context) => {
  context.mock.timers.enable({ apis: ['setInterval'] })
  const urls = ['/first.jpg', '   ', '/next.jpg']
  const fixture = setup(context, {
    loader: async () => urls.shift(),
    keepPreviousOnReload: true,
    pollInterval: 10
  })
  await flush()
  const [image] = fixture.images()
  image.props.onLoad()
  context.mock.timers.tick(10)
  await flush()
  assert.equal(fixture.errors.length, 1)
  assert.deepEqual(fixture.images(), [image])
  assert.equal(byClass(fixture.root, 'sh-lazy-image__error').length, 0)
  context.mock.timers.tick(10)
  await flush()
  assert.equal(fixture.images()[1].props.src, '/next.jpg')
  assert.equal(fixture.errors.length, 1)
})

test('observer polling pauses offscreen and resumes with one timer', async (context) => {
  context.mock.timers.enable({ apis: ['setInterval'] })
  let count = 0
  const fixture = setup(context, {
    lazy: 'observer',
    pollInterval: 10,
    loader: async () => String(++count)
  })
  const [io] = fixture.environment.intersections
  io.notify()
  await flush()
  fixture.images()[0].props.onLoad()
  io.notify(false)
  context.mock.timers.tick(100)
  assert.equal(count, 1)
  io.notify()
  context.mock.timers.tick(10)
  await flush()
  assert.equal(count, 2)
  fixture.unmount()
  assert.equal(io.targets.size, 0)
})

test('unmount releases both blob URLs and ignores queued image and observer events', async (context) => {
  context.mock.timers.enable({ apis: ['setInterval'] })
  let calls = 0
  const revoked = []
  context.mock.method(URL, 'createObjectURL', () => `blob:photo-${calls}`)
  context.mock.method(URL, 'revokeObjectURL', (url) => revoked.push(url))
  const fixture = setup(context, {
    lazy: 'observer',
    pollInterval: 10,
    keepPreviousOnReload: true,
    loader: async () => new Blob([String(++calls)])
  })
  const [observer] = fixture.environment.intersections
  const [target] = observer.targets
  observer.notify()
  await flush()
  fixture.images()[0].props.onLoad()
  context.mock.timers.tick(10)
  await flush()
  const [, pending] = fixture.images()
  assert.equal(pending.props.src, 'blob:photo-2')
  assert.deepEqual(revoked, [])

  fixture.unmount()
  assert.equal(observer.targets.size, 0)
  observer.callback([{ target, isIntersecting: true }], observer)
  pending.props.onLoad()
  pending.props.onError()
  context.mock.timers.tick(100)
  await flush()
  assert.equal(calls, 2)
  assert.deepEqual(revoked.sort(), ['blob:photo-1', 'blob:photo-2'])
  assert.deepEqual(fixture.loads, ['blob:photo-1'])
  assert.deepEqual(fixture.errors, [])
})

test('latest loader wins and stale rejection cannot unlock a current polling request', async (context) => {
  context.mock.timers.enable({ apis: ['setInterval'] })
  const slow = Promise.withResolvers()
  const fast = Promise.withResolvers()
  let calls = 0
  const fixture = setup(context, { loader: () => slow.promise })
  fixture.props.value = {
    loader: () => {
      calls++
      return fast.promise
    },
    pollInterval: 10
  }
  await nextTick()
  assert.equal(calls, 1)
  slow.reject(new Error('stale request'))
  await flush()
  context.mock.timers.tick(10)
  assert.equal(calls, 1)
  assert.deepEqual(fixture.errors, [])
  fast.resolve('/latest.jpg')
  await flush()
  const [image] = fixture.images()
  assert.equal(image.props.src, '/latest.jpg')
  image.props.onLoad()
  assert.deepEqual(fixture.loads, ['/latest.jpg'])
})

test('a slow loader cannot allocate a blob after the replacement has loaded', async (context) => {
  const createUrl = context.mock.method(URL, 'createObjectURL', () => 'blob:stale')
  const slow = Promise.withResolvers()
  const fixture = setup(context, { loader: () => slow.promise })
  fixture.props.value = { loader: async () => '/latest.jpg' }
  await flush()
  const [latest] = fixture.images()
  latest.props.onLoad()
  slow.resolve(new Blob(['obsolete']))
  await flush()
  assert.equal(createUrl.mock.callCount(), 0)
  assert.equal(fixture.images()[0]?.props.src, '/latest.jpg')
  assert.deepEqual(fixture.loads, ['/latest.jpg'])
})

test('retains a loaded blob through replacement failures and releases only owned URLs', async (context) => {
  let created = 0
  const revoked = []
  context.mock.method(URL, 'createObjectURL', () => `blob:${++created}`)
  context.mock.method(URL, 'revokeObjectURL', (url) => revoked.push(url))
  const blob = new Blob(['image'])
  const fixture = setup(context, { loader: async () => blob, keepPreviousOnReload: true })
  await flush()
  const [first] = fixture.images()
  first.props.onLoad()
  await flush()

  fixture.props.value = { src: '/broken.jpg', keepPreviousOnReload: true }
  await flush()
  const [, broken] = fixture.images()
  assert.equal(broken.props.src, '/broken.jpg')
  broken.props.onError()
  await flush()
  assert.equal(fixture.images()[0], first)
  assert.deepEqual(revoked, [])

  fixture.props.value = { src: '/second.jpg', keepPreviousOnReload: true }
  await flush()
  const [, second] = fixture.images()
  broken.props.onLoad()
  second.props.onLoad()
  await flush()
  assert.deepEqual(revoked, ['blob:1'])
  assert.deepEqual(fixture.loads, ['blob:1', '/second.jpg'])

  fixture.props.value = {
    keepPreviousOnReload: true,
    loader: async () => {
      throw new Error('current failure')
    }
  }
  await flush()
  assert.equal(fixture.images()[0], second)
  assert.deepEqual(fixture.errors, [undefined, 'current failure'])

  fixture.props.value = { loader: async () => blob }
  await flush()
  assert.equal(fixture.images()[0].props.src, 'blob:2')
  const late = Promise.withResolvers()
  fixture.props.value = { loader: () => late.promise }
  await nextTick()
  fixture.unmount()
  late.resolve(blob)
  await flush()
  assert.equal(created, 2)
  assert.deepEqual(revoked, ['blob:1', 'blob:2'])
})

test('uses the latest source on first intersection and ignores stale native events', async (context) => {
  const fixture = setup(context, { lazy: 'observer', src: '/before.jpg' })
  fixture.props.value = { lazy: 'observer', src: '/after.jpg' }
  await nextTick()
  assert.deepEqual(fixture.images(), [])
  fixture.environment.intersections[0].notify()
  await flush()
  const [previous] = fixture.images()
  assert.equal(previous.props.src, '/after.jpg')
  fixture.props.value = { lazy: 'observer', src: '/next.jpg' }
  await flush()
  const [current] = fixture.images()
  assert.ok(current !== previous)
  previous.props.onError()
  previous.props.onLoad()
  current.props.onLoad()
  assert.deepEqual(fixture.errors, [])
  assert.deepEqual(fixture.loads, ['/next.jpg'])
})

test('polling reschedules once and stops at zero; load feedback can recreate an inline loader', async (context) => {
  context.mock.timers.enable({ apis: ['setInterval'] })
  const environment = createEnvironment()
  context.after(() => environment.dispose())
  const pollInterval = ref(10)
  const revision = ref(0)
  let calls = 0
  const loader = computed(() => {
    const suffix = revision.value
    return async () => {
      calls++
      return `/photo-${suffix}.jpg`
    }
  })
  const { root } = environment.mount(() =>
    h(ShLazyImage, {
      loader: loader.value,
      async onLoad() {
        await nextTick()
        revision.value++
      },
      pollInterval: pollInterval.value
    })
  )
  await flush()
  byClass(root, 'sh-lazy-image__inner')[0].props.onLoad()
  await flush()
  await flush()
  assert.equal(calls, 1)
  pollInterval.value = 25
  await flush()
  assert.equal(calls, 1)
  context.mock.timers.tick(24)
  assert.equal(calls, 1)
  context.mock.timers.tick(1)
  await flush()
  assert.equal(calls, 2)
  assert.equal(byClass(root, 'sh-lazy-image__inner')[0].props.src, '/photo-1.jpg')
  pollInterval.value = 0
  await flush()
  context.mock.timers.tick(250)
  assert.equal(calls, 2)
})
