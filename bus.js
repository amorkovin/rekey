// App-wide events between main-process modules, so they don't have to import each other.
//   'settings-changed'  — actions, shortcuts, model, pause… changed: re-register shortcuts, rebuild the menu
//   'busy' (boolean)    — a hotkey request started / finished: switch the menu-bar icon
import {EventEmitter} from 'events';

export const bus = new EventEmitter();
