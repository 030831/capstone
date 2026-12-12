// 통합 시연 관문의 시작점. 이전 소개 사이트(src/App.jsx, src/main.jsx, src/styles.css)는 보존용으로만 남아 있고 여기서 쓰지 않습니다.
import React from 'react';
import { createRoot } from 'react-dom/client';
import '../ui/tokens.css';
import './portal.css';
import PortalApp from './PortalApp.jsx';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <PortalApp />
  </React.StrictMode>,
);
