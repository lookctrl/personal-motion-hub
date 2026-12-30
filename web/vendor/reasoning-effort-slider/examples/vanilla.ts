import { mount } from "../adapters/Vanilla";
const instance = mount(document.getElementById("app")!);
export const dispose = () => instance.destroy();
