import { createComponent, createEffect, onMount, onCleanup, type Component } from "solid-js";
import { Dynamic } from "solid-js/web";
import { mount, type SliderInstance, type SliderOptions } from "../motion-runtime";
export const ReasoningEffortSlider: Component<{ options?: SliderOptions<string> }> = (props) => {
  let host: HTMLDivElement | undefined;
  let instance: SliderInstance<string> | undefined;
  onMount(() => {
    instance = mount(host!, props.options);
  });
  createEffect(() => {
    const options = { ...props.options };
    instance?.replace(options);
  });
  onCleanup(() => instance?.destroy());
  return createComponent(Dynamic, {
    component: "div",
    ref: (el: HTMLDivElement) => {
      host = el;
    },
  });
};
export default ReasoningEffortSlider;
