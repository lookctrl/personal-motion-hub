import { mount, unmount } from "svelte";
import Slider from "../adapters/Svelte.svelte";
const view = mount(Slider, {
  target: document.getElementById("app")!,
  props: { options: { height: 420 } },
});
export const dispose = () => unmount(view);
