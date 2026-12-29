import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

if (!document.documentElement.hasAttribute('data-docipdf-boot-failed')) {
  createRoot(document.getElementById('root')!).render(<App />);
}
