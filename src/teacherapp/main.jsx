// 교사 앱의 시작점. 설계 기준: docs/design/DESIGN.md 4·6절.
import React from 'react';
import { createRoot } from 'react-dom/client';
import '../ui/tokens.css';
import './teacherapp.css';
import TeacherApp from './TeacherApp.jsx';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <TeacherApp />
  </React.StrictMode>,
);
