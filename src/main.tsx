import './site-config.js';
import './dwell-interface.js';
import { createRoot } from 'react-dom/client';
import TrackingApp from './tracking/TrackingApp';

const target = document.getElementById('tracking-root');
if (!target) throw new Error('Missing Dwell Eye tracking mount');
createRoot(target).render(<TrackingApp/>);
