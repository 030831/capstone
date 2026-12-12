// 정해진 폭(width, px)의 틀을 부모 폭에 맞게 줄여서 보여 줍니다(커지지는 않음).
//  - height 를 주면 그 높이의 고정 틀(안전 문항 그림처럼 부모 높이를 따라가는 부품용).
//  - height 를 주지 않으면 안쪽 내용의 실제 높이를 재서 맞춥니다. maxHeight 를 주면 그 높이를 넘지 않게 더 줄입니다
//    (묶음이 하나도 잘리지 않게 틀을 넓게 잡고 줄이는 방식입니다).
// A4 미리보기와 활동 화면의 안전 문항 그림이 함께 씁니다. 인쇄할 때는 print.css 가 줄이기를 풉니다.
import React, { useLayoutEffect, useRef, useState } from 'react';

export default function FitFrame({
  width,
  height,
  maxHeight,
  className = '',
  innerClassName = '',
  children,
}) {
  const outer = useRef(null);
  const inner = useRef(null);
  const [fit, setFit] = useState({ scale: 1, h: height || 0 });

  useLayoutEffect(() => {
    const el = outer.current;
    const inn = inner.current;
    if (!el || !inn) return undefined;
    const measure = () => {
      const w = el.clientWidth;
      const h = height ?? inn.offsetHeight;
      let scale = w > 0 ? Math.min(1, w / width) : 1;
      if (maxHeight && h > 0) scale = Math.min(scale, maxHeight / h);
      setFit((prev) => (prev.scale === scale && prev.h === h ? prev : { scale, h }));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    ro.observe(inn);
    return () => ro.disconnect();
  }, [width, height, maxHeight]);

  return (
    <div
      ref={outer}
      className={`ta-fit ${className}`}
      style={{
        width: '100%',
        height: Math.ceil(fit.h * fit.scale),
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <div
        ref={inner}
        className={`ta-fit-inner ${innerClassName}`}
        style={{
          position: 'absolute',
          top: 0,
          left: '50%',
          marginLeft: -width / 2,
          width,
          height,
          transformOrigin: 'top center',
          transform: `scale(${fit.scale})`,
        }}
      >
        {children}
      </div>
    </div>
  );
}
