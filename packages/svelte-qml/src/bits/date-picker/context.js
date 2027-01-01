import { createContext } from '../context.js';

/** What a picker's calendar is given, and the calendar once it is there: `{ props, calendar }`. */
export const pickerContext = createContext('DatePicker');
