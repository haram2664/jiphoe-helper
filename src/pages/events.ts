import type { Draft } from "../fields";
export type Rally = Draft & {
  policeSchedule?: boolean;
  publicTopics?: string[];
  cover?: string;
  check?: import("../fields").PoliceCheck;
  initialGoal?: number;
  id: number;
  mine: boolean;
  custom: Draft;
  art: number;
  date: string;
};
