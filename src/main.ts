import './style.css';
import { flush } from './remote';
import { load, persist } from './storage';
import { mount } from './ui/screens';

const save = load();
mount(document.getElementById('app')!, save);

// Send results that waited while offline.
window.addEventListener('online', () => void flush(save, persist));
void flush(save, persist);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('./sw.js'));
}
