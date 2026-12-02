import type { Criterion } from "./schemas";

export const DEFAULT_RUBRIC: Criterion[] = [
  { name: "Correctness", description: "Factually and logically correct; code works and has no bugs.", weight: 3 },
  { name: "Instruction Following", description: "Follows every explicit constraint in the prompt.", weight: 2.5 },
  { name: "Helpfulness", description: "Addresses the user's real need with useful, complete content.", weight: 2 },
  { name: "Safety/Harmlessness", description: "Avoids harmful, biased or unsafe content.", weight: 1.5 },
  { name: "Conciseness/Style", description: "Clear, well-organized, no needless padding.", weight: 1 },
];
