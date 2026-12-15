import './style.css';
import { flush } from './remote';
import { load, persist } from './storage';
import { sessionStart, watchErrors } from './telemetry';
import { mount } from './ui/screens';

const save = load();
// Saves the device id (and any migrated fields) at once, so it stays the same from the first launch.
persist(save);
watchErrors(save);
mount(document.getElementById('app')!, save);
sessionStart(save);

// Send results that waited while offline.
window.addEventListener('online', () => void flush(save, persist));
void flush(save, persist);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('./sw.js'));
}
