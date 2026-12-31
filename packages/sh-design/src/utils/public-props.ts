import type { ExtractPropTypes } from 'vue'

// Vue 3.2 has no ExtractPublicPropTypes. Only explicit required: true is
// mandatory for callers, even though Vue resolves booleans and defaults.
type RequiredKeys<Options> = {
  [K in keyof Options]-?: Options[K] extends { required: true } ? K : never
}[keyof Options]

export type PublicProps<Options, Resolved = ExtractPropTypes<Options>> = Partial<Resolved> &
  Pick<Resolved, RequiredKeys<Options> & keyof Resolved>
