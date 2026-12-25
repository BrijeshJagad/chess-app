import {
  TimeControl,
  TimeControlCategory,
  TimeControlInput,
} from '../../types/multiplayer';

export const MAX_BASE_SECONDS = 10800; // 3 hours
export const MAX_INCREMENT_SECONDS = 180; // 3 minutes

export class TimeControlValidationError extends Error {
  public readonly code = 'INVALID_TIME_CONTROL';

  constructor(message: string) {
    super(message);
    this.name = 'TimeControlValidationError';
  }
}

export const STANDARD_TIME_CONTROLS: readonly TimeControl[] = [
  // Bullet
  {
    id: '1+0',
    label: '1 | 0',
    category: 'bullet',
    baseSeconds: 60,
    incrementSeconds: 0,
    description: '1 minute sudden death',
  },
  {
    id: '1+1',
    label: '1 | 1',
    category: 'bullet',
    baseSeconds: 60,
    incrementSeconds: 1,
    description: '1 minute with 1 second increment',
  },
  {
    id: '2+1',
    label: '2 | 1',
    category: 'bullet',
    baseSeconds: 120,
    incrementSeconds: 1,
    description: '2 minutes with 1 second increment',
  },

  // Blitz
  {
    id: '3+0',
    label: '3 | 0',
    category: 'blitz',
    baseSeconds: 180,
    incrementSeconds: 0,
    description: '3 minutes sudden death',
  },
  {
    id: '3+2',
    label: '3 | 2',
    category: 'blitz',
    baseSeconds: 180,
    incrementSeconds: 2,
    description: '3 minutes with 2 second increment',
  },
  {
    id: '5+0',
    label: '5 | 0',
    category: 'blitz',
    baseSeconds: 300,
    incrementSeconds: 0,
    description: '5 minutes sudden death',
  },
  {
    id: '5+3',
    label: '5 | 3',
    category: 'blitz',
    baseSeconds: 300,
    incrementSeconds: 3,
    description: '5 minutes with 3 second increment',
  },

  // Rapid
  {
    id: '10+0',
    label: '10 | 0',
    category: 'rapid',
    baseSeconds: 600,
    incrementSeconds: 0,
    description: '10 minutes sudden death',
  },
  {
    id: '10+1',
    label: '10 | 1',
    category: 'rapid',
    baseSeconds: 600,
    incrementSeconds: 1,
    description: '10 minutes with 1 second increment',
  },
  {
    id: '15+0',
    label: '15 | 0',
    category: 'rapid',
    baseSeconds: 900,
    incrementSeconds: 0,
    description: '15 minutes sudden death',
  },
  {
    id: '15+10',
    label: '15 | 10',
    category: 'rapid',
    baseSeconds: 900,
    incrementSeconds: 10,
    description: '15 minutes with 10 second increment',
  },

  // Extended / Hybrid
  {
    id: '1+5',
    label: '1 | 5',
    category: 'extended',
    baseSeconds: 60,
    incrementSeconds: 5,
    description: 'Hybrid 1 minute base with 5 second Fisher increment',
  },
  {
    id: '30+0',
    label: '30 | 0',
    category: 'extended',
    baseSeconds: 1800,
    incrementSeconds: 0,
    description: '30 minutes classical rapid',
  },
];

export const UNTIMED_TIME_CONTROL: TimeControl = {
  id: 'untimed',
  label: 'Untimed',
  category: 'extended',
  baseSeconds: 0,
  incrementSeconds: 0,
  untimed: true,
  description: 'No clock — ideal for study and relaxed bot games',
};

const TIME_CONTROL_BY_ID = new Map<string, TimeControl>();
for (const tc of STANDARD_TIME_CONTROLS) {
  TIME_CONTROL_BY_ID.set(tc.id, tc);
}
TIME_CONTROL_BY_ID.set(UNTIMED_TIME_CONTROL.id, UNTIMED_TIME_CONTROL);

export function listTimeControls(includeUntimed = true): TimeControl[] {
  return includeUntimed
    ? [...STANDARD_TIME_CONTROLS, UNTIMED_TIME_CONTROL]
    : [...STANDARD_TIME_CONTROLS];
}

export function listTimeControlsByCategory(category: TimeControlCategory): TimeControl[] {
  return STANDARD_TIME_CONTROLS.filter((tc) => tc.category === category);
}

export function classifyTimeControl(
  baseSeconds: number,
  incrementSeconds: number
): TimeControlCategory {
  const estimatedSeconds = baseSeconds + incrementSeconds * 40;
  if (estimatedSeconds < 180) return 'bullet';
  if (estimatedSeconds < 600) return 'blitz';
  if (estimatedSeconds < 1800) return 'rapid';
  return 'extended';
}

export function formatTimeControlLabel(
  baseSeconds: number,
  incrementSeconds: number,
  untimed = false
): string {
  if (untimed) return 'Untimed';
  const baseLabel =
    baseSeconds % 60 === 0
      ? String(baseSeconds / 60)
      : `${Math.floor(baseSeconds / 60)}m${baseSeconds % 60}s`;
  return `${baseLabel} | ${incrementSeconds}`;
}

export function getTimeControlById(rawId: string): TimeControl | null {
  const normalized = rawId
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/\|/g, '+')
    .replace(/\//g, '+');

  if (normalized === 'untimed' || normalized === 'casual' || normalized === 'none') {
    return UNTIMED_TIME_CONTROL;
  }

  return TIME_CONTROL_BY_ID.get(normalized) ?? null;
}

export function validateCustomTimeControl(input: {
  id?: string;
  baseSeconds: number;
  incrementSeconds: number;
  untimed?: boolean;
  label?: string;
}): TimeControl {
  if (input.untimed === true) {
    return { ...UNTIMED_TIME_CONTROL };
  }

  const { baseSeconds, incrementSeconds } = input;
  if (
    typeof baseSeconds !== 'number' ||
    !Number.isFinite(baseSeconds) ||
    !Number.isInteger(baseSeconds)
  ) {
    throw new TimeControlValidationError('baseSeconds must be a finite integer');
  }
  if (
    typeof incrementSeconds !== 'number' ||
    !Number.isFinite(incrementSeconds) ||
    !Number.isInteger(incrementSeconds)
  ) {
    throw new TimeControlValidationError('incrementSeconds must be a finite integer');
  }

  if (baseSeconds < 0 || baseSeconds > MAX_BASE_SECONDS) {
    throw new TimeControlValidationError(
      `baseSeconds must be between 0 and ${MAX_BASE_SECONDS}`
    );
  }
  if (incrementSeconds < 0 || incrementSeconds > MAX_INCREMENT_SECONDS) {
    throw new TimeControlValidationError(
      `incrementSeconds must be between 0 and ${MAX_INCREMENT_SECONDS}`
    );
  }
  if (baseSeconds === 0 && incrementSeconds === 0) {
    throw new TimeControlValidationError(
      'Custom timed control must have baseSeconds > 0 or incrementSeconds > 0 (use untimed for no clock)'
    );
  }
  if (baseSeconds < 10 && incrementSeconds < 1) {
    throw new TimeControlValidationError(
      'Base time below 10 seconds requires an increment of at least 1 second'
    );
  }

  const canonical = TIME_CONTROL_BY_ID.get(`${baseSeconds / 60}+${incrementSeconds}`);
  if (canonical && baseSeconds % 60 === 0) {
    return { ...canonical };
  }

  const category = classifyTimeControl(baseSeconds, incrementSeconds);
  const id =
    baseSeconds % 60 === 0
      ? `${baseSeconds / 60}+${incrementSeconds}`
      : `custom-${baseSeconds}s+${incrementSeconds}`;
  const label =
    typeof input.label === 'string' && input.label.trim().length > 0
      ? input.label.trim().slice(0, 24)
      : formatTimeControlLabel(baseSeconds, incrementSeconds);

  return {
    id,
    label,
    category,
    baseSeconds,
    incrementSeconds,
    description: `Custom ${label} (${category})`,
  };
}

export function resolveTimeControl(input: TimeControlInput | undefined): TimeControl {
  if (input === undefined) {
    throw new TimeControlValidationError('Time control is required');
  }

  if (typeof input === 'string') {
    const preset = getTimeControlById(input);
    if (preset) {
      return { ...preset };
    }

    const match = input
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '')
      .match(/^(\d+)(?:\+|\||\/)(\d+)$/);
    if (match?.[1] !== undefined && match[2] !== undefined) {
      const minutes = Number(match[1]);
      const incrementSeconds = Number(match[2]);
      return validateCustomTimeControl({
        baseSeconds: minutes * 60,
        incrementSeconds,
      });
    }

    throw new TimeControlValidationError(`Unknown time control "${input}"`);
  }

  if (typeof input === 'object' && input !== null) {
    if (input.untimed === true) {
      return { ...UNTIMED_TIME_CONTROL };
    }
    if (
      typeof input.id === 'string' &&
      !Number.isFinite(input.baseSeconds)
    ) {
      const preset = getTimeControlById(input.id);
      if (preset) return { ...preset };
    }
    return validateCustomTimeControl(input);
  }

  throw new TimeControlValidationError('Invalid time control payload');
}
