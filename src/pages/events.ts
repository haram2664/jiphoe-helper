import type { Draft } from "../fields";
export type Rally = Draft & {
  id: number;
  mine: boolean;
  custom: Draft;
  art: number;
  date: string;
};
