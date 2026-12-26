<script>
  import { bindRefAttach } from '../bits/bind-ref.js'
  import { buttonVariants } from './button-variants.js'

  let {
    ref = $bindable(null),
    variant = 'default',
    size = 'default',
    class: className = '',
    children = undefined,
    ...rest
  } = $props()

  const attachRef = bindRefAttach(
    () => ref,
    (v) => (ref = v),
  )
</script>

<button {@attach attachRef} type="button" {...rest} class={buttonVariants({ variant, size, class: className })}>
  {@render children?.()}
</button>
