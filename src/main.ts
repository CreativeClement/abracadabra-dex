import { Buffer } from 'buffer';
import './style.css';
globalThis.Buffer = Buffer;
await import('./app');
