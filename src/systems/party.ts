import { plural } from '../utils/format';

export type ExtensionChoice = 'to5' | 'to10' | 'endless';

export interface PartyProgress {
  cycle: number;
  maxCycles: number;
  durationYears: 2 | 5 | 10;
  endless: boolean;
}

export interface ExtensionOption {
  choice: ExtensionChoice;
  label: string;
  hint: string;
}

export function isPartyFinal(progress: PartyProgress): boolean {
  return !progress.endless && progress.cycle >= progress.maxCycles;
}

export function extensionOptions(progress: PartyProgress): ExtensionOption[] {
  if (progress.endless) return [];
  const options: ExtensionOption[] = [];
  if (progress.maxCycles <= 24 && progress.durationYears < 5) {
    const months = Math.max(1, 60 - progress.cycle);
    options.push({
      choice: 'to5',
      label: 'До 5 лет',
      hint: `ещё ${months} ${plural(months, 'месяц', 'месяца', 'месяцев')}`,
    });
  }
  if (progress.maxCycles < 120) {
    const months = Math.max(1, 120 - progress.cycle);
    options.push({
      choice: 'to10',
      label: 'До 10 лет',
      hint: `ещё ${months} ${plural(months, 'месяц', 'месяца', 'месяцев')}`,
    });
  }
  options.push({
    choice: 'endless',
    label: 'Бессрочная игра',
    hint: 'играйте без ограничения срока',
  });
  return options;
}

export function applyExtension(
  progress: PartyProgress,
  choice: ExtensionChoice,
): PartyProgress {
  if (choice === 'to5') {
    return { ...progress, durationYears: 5, maxCycles: 60, endless: false };
  }
  if (choice === 'to10') {
    return { ...progress, durationYears: 10, maxCycles: 120, endless: false };
  }
  return { ...progress, endless: true };
}
