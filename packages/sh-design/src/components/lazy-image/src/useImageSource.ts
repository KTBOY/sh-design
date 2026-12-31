import {
  computed,
  nextTick,
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  onMounted,
  ref,
  shallowRef,
  watch
} from 'vue'
import type { Ref, SetupContext } from 'vue'
import type { LazyImageEmits, LazyImageProps, LazyImageStatus } from './lazy-image'
import { observeIntersection } from '../../../utils/intersection'

interface ImageSource {
  id: number
  url: string
  isObject: boolean
}

type SourceProps = Pick<
  LazyImageProps,
  'src' | 'loader' | 'lazy' | 'rootMargin' | 'pollInterval' | 'keepPreviousOnReload'
>
type SourceEmit = SetupContext<Pick<LazyImageEmits, 'load' | 'error'>>['emit']

/** Owns each request, the corresponding image nodes and any Blob URLs it creates. */
export function useImageSource(
  props: SourceProps,
  emit: SourceEmit,
  root: Ref<HTMLElement | null>,
  imageNodes: Ref<HTMLImageElement[]>
) {
  const status = ref<LazyImageStatus>(props.lazy === 'observer' ? 'idle' : 'loading')
  const displayed = shallowRef<ImageSource>()
  const pending = shallowRef<ImageSource>()
  const images = computed(() => [displayed.value, pending.value].filter((source) => !!source))
  let imageId = 0
  let generation = 0
  let requesting = false
  // Seed the same pending node for SSR and the client's first render. Observer
  // and loader sources must still wait for client-side visibility / mounting.
  let started = !props.loader && props.lazy !== 'observer'
  if (started) setPending(props.src)
  let active = true
  let nearViewport = true
  let notifying = false
  let pollTimer: ReturnType<typeof setInterval> | undefined
  let stopObserving: (() => void) | undefined
  const observerMargin = computed(() => (props.lazy === 'observer' ? props.rootMargin : null))

  function clearImage(target: typeof pending) {
    if (target.value?.isObject) URL.revokeObjectURL(target.value.url)
    target.value = undefined
  }

  function prepareImage() {
    clearImage(pending)
    if (!props.keepPreviousOnReload) clearImage(displayed)
    status.value = displayed.value ? 'loaded' : 'loading'
  }

  function setPending(url: string, isObject = false) {
    if (url) pending.value = { id: ++imageId, url, isObject }
  }

  // A parent state update from these events can recreate an inline loader in the
  // same Vue flush. Later polls still read the newest callback from props.
  function notifyImage(notify: () => void) {
    notifying = true
    notify()
    // Also cover handlers that await nextTick before updating the parent.
    nextTick(() => {
      nextTick(() => {
        notifying = false
      })
    })
  }

  function failImage(error?: Error) {
    clearImage(pending)
    status.value = displayed.value ? 'loaded' : 'error'
    notifyImage(() => emit('error', error ? { error } : {}))
  }

  async function runLoader() {
    const loader = props.loader
    if (!loader || requesting || pending.value) return
    const requestGeneration = generation
    requesting = true
    prepareImage()
    try {
      const result = await loader()
      if (requestGeneration !== generation) return
      if (typeof result === 'string') {
        if (!result.trim()) throw new Error('ShLazyImage loader returned an empty URL')
        setPending(result)
      } else setPending(URL.createObjectURL(result), true)
    } catch (e) {
      if (requestGeneration === generation) failImage(e instanceof Error ? e : new Error(String(e)))
    } finally {
      if (requestGeneration === generation) requesting = false
    }
  }

  function syncPolling() {
    clearInterval(pollTimer)
    pollTimer = undefined
    if (active && nearViewport && started && props.loader && props.pollInterval > 0) {
      pollTimer = setInterval(runLoader, props.pollInterval)
    }
  }

  function replaceSource() {
    generation++
    requesting = false
    clearImage(pending)
    if (props.loader) void runLoader()
    else {
      prepareImage()
      setPending(props.src)
    }
  }

  function start() {
    if (started) return
    started = true
    replaceSource()
    syncPolling()
  }

  function onImgLoad(source: ImageSource) {
    if (pending.value !== source) return
    clearImage(displayed)
    displayed.value = source
    pending.value = undefined
    status.value = 'loaded'
    notifyImage(() => emit('load', { url: source.url }))
  }

  function onImgError(source: ImageSource) {
    if (pending.value === source) failImage()
  }

  function syncVisibility() {
    stopObserving?.()
    stopObserving = undefined
    nearViewport = true
    const polling = !!props.loader && props.pollInterval > 0
    if (observerMargin.value !== null && root.value && (!started || polling)) {
      stopObserving = observeIntersection(
        root.value,
        (entries) => {
          nearViewport = entries[entries.length - 1].isIntersecting
          if (nearViewport && !polling) {
            stopObserving?.()
            stopObserving = undefined
          }
          if (!started && nearViewport) start()
          else syncPolling()
        },
        { rootMargin: observerMargin.value, threshold: 0.01 }
      )
      nearViewport = !stopObserving
    }
    if (!started && nearViewport) start()
    else syncPolling()
  }

  onMounted(() => {
    // A server-rendered image can finish before Vue attaches its listeners.
    // The pending identity check in both handlers rejects a later duplicate event.
    const source = pending.value
    const image = imageNodes.value[0]
    if (source && image?.complete) {
      if (image.naturalWidth > 0) onImgLoad(source)
      else onImgError(source)
    }
    syncVisibility()
  })
  onDeactivated(() => {
    active = false
    stopObserving?.()
    stopObserving = undefined
    syncPolling()
  })
  onActivated(() => {
    if (active) return
    active = true
    syncVisibility()
  })

  onBeforeUnmount(() => {
    generation++
    started = false
    syncPolling()
    stopObserving?.()
    stopObserving = undefined
    clearImage(pending)
    clearImage(displayed)
  })

  watch(
    [() => props.loader, () => props.src, () => props.pollInterval, observerMargin],
    (
      [loader, src, interval, margin],
      [previousLoader, previousSrc, previousInterval, previousMargin]
    ) => {
      const modeChanged = !!loader !== !!previousLoader
      if (started) {
        const loaderChanged = !!loader && loader !== previousLoader && !notifying
        if (modeChanged || loaderChanged || (!loader && src !== previousSrc)) replaceSource()
      }
      if (active && (modeChanged || interval !== previousInterval || margin !== previousMargin)) {
        syncVisibility()
      }
    }
  )

  return { status, displayed, pending, images, onImgLoad, onImgError }
}
