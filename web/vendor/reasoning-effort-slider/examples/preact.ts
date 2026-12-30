import { h, render } from "preact";
import Slider from "../adapters/Preact";
const host = document.getElementById("app")!;
render(h(Slider, { options: { height: 420 } }), host);
export const dispose = () => render(null, host);
