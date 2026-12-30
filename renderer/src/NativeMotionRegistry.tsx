import React, { createContext, useContext, type ReactNode } from "react";

export type NativeMotionEntry = {
  Component: React.ComponentType<Record<string, unknown>>;
  exportName: string;
};

export type NativeMotionRegistryValue = Record<string, NativeMotionEntry>;

const NativeMotionContext = createContext<NativeMotionRegistryValue>({});

export function NativeMotionProvider({
  registry,
  children,
}: {
  registry: NativeMotionRegistryValue;
  children: ReactNode;
}) {
  return (
    <NativeMotionContext.Provider value={registry}>
      {children}
    </NativeMotionContext.Provider>
  );
}

export function useNativeMotionRegistry(): NativeMotionRegistryValue {
  return useContext(NativeMotionContext);
}
