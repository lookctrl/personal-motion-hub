import { createComponent } from "solid-js";
import { render } from "solid-js/web";
import Slider from "../adapters/Solid";
export const dispose = render(
  () => createComponent(Slider, { options: { height: 420 } }),
  document.getElementById("app")!,
);
