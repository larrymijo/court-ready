import { create } from 'zustand';

import { DEFAULT_PERIOD, type PeriodId } from '@/lib/statsPeriod';

/** The period that every Progress view and exercise page shows. Not saved: the app opens with 4 weeks. */
export const useProgressPeriod = create<{ id: PeriodId; choose: (id: PeriodId) => void }>((set) => ({
  id: DEFAULT_PERIOD,
  choose: (id) => set({ id }),
}));
