import { useState } from "react";
import { createRoot } from "react-dom/client";
import { ReasoningEffortSlider } from "../ReasoningEffortSlider";

const levels = [
  { value: "low", label: "简单" },
  { value: "medium", label: "中度" },
  { value: "high", label: "深度" },
  { value: "xhigh", label: "极高" },
  { value: "max", label: "最高" },
] as const;

function Example() {
  const [value, setValue] = useState<(typeof levels)[number]["value"]>("medium");
  return <ReasoningEffortSlider levels={levels} value={value} onValueChange={setValue} />;
}

const root = createRoot(document.getElementById("app")!);
root.render(<Example />);
export const dispose = () => root.unmount();
