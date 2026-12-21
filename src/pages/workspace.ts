import { useLayoutEffect, useState } from "react";
import { scoped } from "./community";

export function readTab<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(sessionStorage.getItem(key) || "null") ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeTab(key: string, value: unknown) {
  try {
    if (value === undefined) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* 저장 공간이 부족해도 입력은 계속할 수 있다. */
  }
}

// 새로고침 시에만 복원한다. 사용자가 화면을 닫으면 작업 사본도 제거한다.
export function useTabField<T>(name: string, fallback: T) {
  const [key] = useState(() => scoped("work:" + name));
  const [value, set] = useState<T>(() => readTab(key, fallback));
  useLayoutEffect(() => {
    writeTab(key, value);
  }, [key, value]);
  useLayoutEffect(() => () => writeTab(key, undefined), [key]);
  return [value, set] as const;
}
