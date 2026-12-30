import React from "react";
import { AbsoluteFill, useVideoConfig } from "remotion";
import { getBuiltinMotionComponent } from "./BuiltinMotionRegistry";
import { useNativeMotionRegistry } from "./NativeMotionRegistry";
import type { StudioPalette, StudioScene } from "./types";

type NativeMotionRendererProps = {
  scene: StudioScene;
  palette: StudioPalette;
  fontFamily: string;
  registry?: Record<
    string,
    {
      Component: React.ComponentType<Record<string, unknown>>;
      exportName: string;
    }
  >;
};

export function NativeMotionRenderer({
  scene,
  palette,
  fontFamily,
  registry: providedRegistry,
}: NativeMotionRendererProps) {
  const { width, height } = useVideoConfig();
  const contextRegistry = useNativeMotionRegistry();
  const registry = providedRegistry ?? contextRegistry;
  const BuiltinComponent = getBuiltinMotionComponent(scene.motionId);
  if (BuiltinComponent) {
    return (
      <BuiltinComponent
        scene={scene}
        palette={palette}
        fontFamily={fontFamily}
      />
    );
  }
  const key = scene.nativeMotionKey;
  if (!key) return null;
  const Component = registry[key]?.Component;
  if (!Component) return null;
  const numeric = scene.headline.match(/[\d,.%]+/)?.[0];
  const props: Record<string, unknown> = {
    stat: numeric || scene.headline,
    context: scene.body,
    source: scene.headline,
    headline: scene.headline,
    title: scene.headline,
    text: scene.body,
    subhead: scene.body,
    body: scene.body,
    code: scene.body,
    filename: scene.headline,
  };
  const scale = Math.min(width / 1920, height / 1080);
  const scaledWidth = 1920 * scale;
  const scaledHeight = 1080 * scale;
  return (
    <AbsoluteFill>
      <div
        style={{
          position: "absolute",
          top: (height - scaledHeight) / 2,
          left: (width - scaledWidth) / 2,
          width: 1920,
          height: 1080,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
        }}
      >
        <Component {...props} />
      </div>
    </AbsoluteFill>
  );
}
