import { createApp, h } from "vue";
import Slider from "../adapters/Vue";
const app = createApp({ render: () => h(Slider, { options: { height: 420 } }) });
app.mount("#app");
export const dispose = () => app.unmount();
