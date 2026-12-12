import React from 'react';
import { createRoot } from 'react-dom/client';
import '../ui/tokens.css';
import '../ui/tokens.semantic.css';
import VisualMathStudioApp from './VisualMathStudioApp.jsx';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <VisualMathStudioApp />
  </React.StrictMode>,
);
