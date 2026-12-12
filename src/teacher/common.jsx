// 교사 화면 여러 곳에서 쓰는 작은 조각: 데이터 불러오기 훅, 위치 표시, 불러오는 중/오류 표시, 아바타.
import React, { useCallback, useEffect, useState } from 'react';
import {
  Bird,
  Cat,
  ChevronLeft,
  Dog,
  Fish,
  PawPrint,
  Rabbit,
  Squirrel,
  Turtle,
  UserRound,
} from 'lucide-react';
import { avatarName } from './labels';

/**
 * 서버에서 데이터를 불러옵니다.
 *   const [state, reload, setData] = useLoad(() => api.getX(id), [id]);
 *   state = { loading: true } | { data } | { error }
 *
 * React 19 lint 규칙(effect 안에서 동기 setState 금지)을 지키려고, "불러오는 중"은 상태로 두지 않고
 * "지금 받은 결과가 지금 주소(key)의 것인지"로 계산합니다. setState 는 비동기 응답이 온 뒤에만 합니다.
 * setData 는 저장 후 서버가 돌려준 값으로 화면을 고칠 때 씁니다(다시 불러오지 않음).
 */
export function useLoad(loader, deps) {
  const [version, setVersion] = useState(0);
  const key = JSON.stringify(deps) + ':' + version;
  const [result, setResult] = useState({ key: null });

  useEffect(() => {
    let alive = true;
    loader().then(
      (data) => alive && setResult({ key, data }),
      (error) => alive && setResult({ key, error }),
    );
    return () => {
      alive = false;
    };
    // loader 는 매번 새로 만들어지므로 key(=deps+version)가 바뀔 때만 다시 부릅니다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const setData = useCallback((update) => {
    setResult((r) => ({ ...r, data: typeof update === 'function' ? update(r.data) : update }));
  }, []);

  if (result.key !== key) return [{ loading: true }, reload, setData];
  return [result, reload, setData];
}

/** 불러오는 중이거나 오류면 그 안내를, 아니면 null 을 돌려줍니다. 401 은 TeacherApp 이 로그인 화면으로 바꿉니다. */
export function LoadState({ state, onRetry }) {
  if (state.loading) {
    return (
      <p className="tc-loading" role="status">
        불러오는 중입니다…
      </p>
    );
  }
  if (state.error) {
    return (
      <div className="tc-error" role="alert">
        <p>{state.error.message}</p>
        {onRetry && state.error.kind !== 'auth' && (
          <button type="button" className="btn btn-secondary" onClick={onRetry}>
            다시 불러오기
          </button>
        )}
      </div>
    );
  }
  return null;
}

/**
 * 위치 표시(학급 › 학생 › 회차)와 뒤로 가기.
 * items: [{ label, href? }] — 마지막 항목은 지금 화면이므로 링크가 아닙니다.
 * back: 뒤로 가기 링크 주소(한 단계 위 화면).
 */
export function Crumbs({ items, back }) {
  return (
    <div className="tc-crumbs">
      {back && (
        <a className="tc-back" href={back}>
          <ChevronLeft size={18} aria-hidden="true" />
          뒤로
        </a>
      )}
      <nav aria-label="위치">
        <ol>
          {items.map((item, i) => {
            const last = i === items.length - 1;
            return (
              <li key={i}>
                {last || !item.href ? (
                  <span aria-current={last ? 'page' : undefined}>{item.label}</span>
                ) : (
                  <a href={item.href}>{item.label}</a>
                )}
              </li>
            );
          })}
        </ol>
      </nav>
    </div>
  );
}

const AVATAR_ICONS = {
  rabbit: Rabbit,
  bear: PawPrint, // lucide-react 에 곰 아이콘이 없어서 발자국으로 대신합니다.
  cat: Cat,
  dog: Dog,
  bird: Bird,
  fish: Fish,
  turtle: Turtle,
  squirrel: Squirrel,
};

/** 학생 아바타(아이콘). 이름이 있으면 화면 낭독기에도 읽힙니다. */
export function Avatar({ avatar, size = 22, decorative = false }) {
  const Icon = AVATAR_ICONS[avatar] || UserRound;
  const name = avatarName(avatar);
  return (
    <span
      className="tc-avatar"
      role={decorative || !name ? undefined : 'img'}
      aria-label={decorative || !name ? undefined : `아바타 ${name}`}
      aria-hidden={decorative || !name ? 'true' : undefined}
    >
      <Icon size={size} aria-hidden="true" />
    </span>
  );
}

export { AVATAR_ICONS };
