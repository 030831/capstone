// 학생 앱의 시작점. 설계 기준: docs/design/DESIGN.md 4~5절.
import React from 'react';
import { createRoot } from 'react-dom/client';
import '../ui/tokens.css';
import './student.css';
import StudentApp from './StudentApp.jsx';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <StudentApp />
  </React.StrictMode>,
);
