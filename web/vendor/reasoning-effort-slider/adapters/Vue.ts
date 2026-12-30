import { defineComponent, h, ref, onMounted, onBeforeUnmount, watch, type PropType } from "vue";
import { mount, type SliderOptions, type SliderInstance } from "../motion-runtime";
export const ReasoningEffortSlider = defineComponent({
  name: "ReasoningEffortSlider",
  props: { options: { type: Object as PropType<SliderOptions<string>>, default: () => ({}) } },
  setup(props) {
    const host = ref<HTMLElement>();
    let instance: SliderInstance<string> | undefined;
    onMounted(() => {
      instance = mount(host.value!, props.options);
    });
    watch(
      () => ({ ...props.options }),
      (options) => instance?.replace(options),
    );
    onBeforeUnmount(() => instance?.destroy());
    return () => h("div", { ref: host });
  },
});
export default ReasoningEffortSlider;
