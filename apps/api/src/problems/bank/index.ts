import type { ProblemDefinition } from '../types';
import { bestContiguousStretch } from './best-contiguous-stretch';
import { bracketBalance } from './bracket-balance';
import { countLandRegions } from './count-land-regions';
import { editSteps } from './edit-steps';
import { fewestCoins } from './fewest-coins';
import { longestRunWithoutRepeats } from './longest-run-without-repeats';
import { mazeShortestPath } from './maze-shortest-path';
import { mergeBookingSlots } from './merge-booking-slots';
import { pairWithTargetSum } from './pair-with-target-sum';
import { rainwaterBetweenWalls } from './rainwater-between-walls';
import { staircaseStrides } from './staircase-strides';
import { taskDependencies } from './task-dependencies';
import { turnTheGrid } from './turn-the-grid';

/** The problem bank, roughly in order of difficulty. All problems are original to PairPrep. */
export const PROBLEMS: ProblemDefinition[] = [
  pairWithTargetSum,
  bracketBalance,
  bestContiguousStretch,
  turnTheGrid,
  mergeBookingSlots,
  longestRunWithoutRepeats,
  countLandRegions,
  staircaseStrides,
  fewestCoins,
  taskDependencies,
  mazeShortestPath,
  rainwaterBetweenWalls,
  editSteps,
];
