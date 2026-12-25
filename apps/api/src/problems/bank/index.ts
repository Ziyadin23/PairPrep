import type { ProblemDefinition } from '../types';
import { bestContiguousStretch } from './best-contiguous-stretch';
import { bracketBalance } from './bracket-balance';
import { countLandRegions } from './count-land-regions';
import { editSteps } from './edit-steps';
import { fewestCoins } from './fewest-coins';
import { joinTheRopes } from './join-the-ropes';
import { longestRunWithoutRepeats } from './longest-run-without-repeats';
import { mazeShortestPath } from './maze-shortest-path';
import { mergeBookingSlots } from './merge-booking-slots';
import { pairWithTargetSum } from './pair-with-target-sum';
import { rainwaterBetweenWalls } from './rainwater-between-walls';
import { slowestReadingPace } from './slowest-reading-pace';
import { staircaseStrides } from './staircase-strides';
import { stretchesWithTotal } from './stretches-with-total';
import { taskDependencies } from './task-dependencies';
import { traceTheWord } from './trace-the-word';
import { turnTheGrid } from './turn-the-grid';

/** The problem bank, roughly in order of difficulty. All problems are original to PairPrep. */
export const PROBLEMS: ProblemDefinition[] = [
  pairWithTargetSum,
  bracketBalance,
  bestContiguousStretch,
  turnTheGrid,
  mergeBookingSlots,
  longestRunWithoutRepeats,
  slowestReadingPace,
  joinTheRopes,
  stretchesWithTotal,
  countLandRegions,
  traceTheWord,
  staircaseStrides,
  fewestCoins,
  taskDependencies,
  mazeShortestPath,
  rainwaterBetweenWalls,
  editSteps,
];
