<script lang="ts">
  import { onMount } from "svelte";
  import { mount, type SliderInstance, type SliderOptions } from "../motion-runtime";

  let {options = {}}: {options?: SliderOptions<string>} = $props();
  let host: HTMLDivElement;
  let instance: SliderInstance<string> | undefined;
  onMount(() => {
    instance = mount(host, options);
    return () => instance?.destroy();
  });
  $effect(() => {
    const next = {...options};
    instance?.replace(next);
  });
</script>
<div bind:this={host}></div>
