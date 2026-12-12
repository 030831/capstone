// 태블릿 베젤 프레임(장식). 안의 화면은 StudentPreview 가 학생 앱과 같은 배치로 그립니다.
// 문항이 없을 때는 빈 화면 안내를 같은 프레임 안에 보여 자리가 덜컥거리지 않게 합니다.
import React from 'react';
import { TabletSmartphone } from 'lucide-react';

export default function TabletFrame({ children, empty }) {
  return (
    <div className="ps-tablet">
      <span className="ps-tablet-cam" aria-hidden="true" />
      <div className="ps-tablet-screen">
        {children || (
          <div className="ps-tablet-empty">
            <TabletSmartphone size={28} aria-hidden="true" />
            <p>{empty}</p>
          </div>
        )}
      </div>
    </div>
  );
}
