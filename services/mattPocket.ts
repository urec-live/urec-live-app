import { NativeModule, requireNativeModule } from "expo-modules-core";
type Events = { reply: () => void; interrupted: () => void };
declare class Pocket extends NativeModule<Events> {
  permission(): Promise<boolean>;
  start(): Promise<void>;
  speak(line: string): Promise<void>;
  stop(): Promise<void>;
  tone(): void;
}
export const mattPocket = requireNativeModule<Pocket>("MattPocket");
