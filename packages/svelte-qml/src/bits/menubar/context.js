import { createContext } from '../context.js';

export const menubarContext = createContext('Menubar');
/** Which menu of the bar this is: `{ value }`. */
export const menubarMenuContext = createContext('Menubar.Menu');
