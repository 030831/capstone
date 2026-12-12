// PopoverSelect(src/ui/primitives/PopoverSelect.jsx) 조작 공용 함수. 브라우저 기본 <select> 의 selectOption 을 대신한다.
// 트리거 버튼을 누르면 body 에 role="listbox" 가 열리고, 항목은 role="option"(data-value = 항목 값, 글자 = 항목 이름).
import { expect } from '@playwright/test';

/**
 * 펼침 목록에서 항목 하나를 고른다.
 * @param {import('@playwright/test').Page} page
 * @param {string|import('@playwright/test').Locator} trigger  트리거 선택자(예: '#ta-classroom') 또는 로케이터
 * @param {{ value?: string|number, label?: string|RegExp }} target  value 는 항목 값(data-value), label 은 보이는 이름
 */
export async function choosePopoverOption(page, trigger, { value, label }) {
  const btn = typeof trigger === 'string' ? page.locator(trigger) : trigger;
  await btn.click();
  const list = page.getByRole('listbox');
  await expect(list).toBeVisible();
  const option =
    value !== undefined
      ? list.locator(`[role="option"][data-value="${String(value)}"]`)
      : list.getByRole('option', { name: label });
  await option.click();
  await expect(list).toHaveCount(0);
}

/** 학급 전환기(#ta-classroom)에서 학급 id 로 고른다. */
export function selectClassroom(page, classroomId) {
  return choosePopoverOption(page, '#ta-classroom', { value: classroomId });
}
