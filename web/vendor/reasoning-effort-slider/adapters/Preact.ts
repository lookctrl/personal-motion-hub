import { h } from "preact";
import { useRef, useLayoutEffect } from "preact/hooks";
import { mount, type SliderOptions, type SliderInstance } from "../motion-runtime";

export function ReasoningEffortSlider({ options = {} }: { options?: SliderOptions<string> }) {
  const element = useRef<HTMLDivElement>(null);
  const instance = useRef<SliderInstance<string> | null>(null);
  useLayoutEffect(() => {
    instance.current = mount(element.current!, options);
    return () => {
      instance.current?.destroy();
      instance.current = null;
    };
  }, []);
  useLayoutEffect(() => instance.current?.replace({ ...options }));
  return h("div", { ref: element });
}
export default ReasoningEffortSlider;
