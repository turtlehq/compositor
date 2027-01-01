import { Time } from '../calendar/dates.js';

/** The time a field starts from: the value's, or midnight. */
export const startingTime = (value) => value ?? new Time(0, 0);
