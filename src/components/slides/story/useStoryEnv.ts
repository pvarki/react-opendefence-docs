import { useSyncExternalStore } from "react";
import { useReducedMotion } from "@/components/reader/useReducedMotion";

type Connection = EventTarget & { saveData?: boolean };
const connection = () =>
  (navigator as Navigator & { connection?: Connection }).connection;

function subscribeSaveData(callback: () => void) {
  const target = connection();
  target?.addEventListener("change", callback);
  return () => target?.removeEventListener("change", callback);
}

/**
 * False under reduced motion and under Data Saver: the pictures stand still
 * and no clip plays.
 */
export function useMotionAllowed(): boolean {
  const reduced = useReducedMotion();
  const saveData = useSyncExternalStore(
    subscribeSaveData,
    () => connection()?.saveData === true,
    () => false,
  );
  return !reduced && !saveData;
}
