// 태블릿/종이 표시: 아이콘 + 글. 아이콘만으로 구분하지 않도록 글이 항상 함께 있다.
import React from 'react';
import { FileText, Tablet } from 'lucide-react';
import { MEDIUM_LABEL } from '../labels.js';

export default function MediumMark({ medium }) {
  const Icon = medium === 'PAPER' ? FileText : Tablet;
  return (
    <span className="ta-stu-medium">
      <Icon size={15} aria-hidden="true" />
      {MEDIUM_LABEL[medium] || ''}
    </span>
  );
}
