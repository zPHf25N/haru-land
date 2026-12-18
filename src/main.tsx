import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/ui.css';
import './styles/app.css';
import App from './App';

// no StrictMode: the WebGL village is created once and lives for the whole page
createRoot(document.getElementById('root')!).render(<App />);
