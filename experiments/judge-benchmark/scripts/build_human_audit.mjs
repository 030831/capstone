/**
 * 아침 사람 블라인드 확정용 경량 채점 시트
 *   node scripts/build_human_audit.mjs → morning_human_audit.html + morning_human_audit_key.json
 * 대상: D_real ∪ D_clean 중 (어느 심판·조건이든 막은 문항 또는 opus 참조가 결함으로 본 문항) 전부 + 나머지에서 무작위 20%.
 * 화면에는 근거·문항·보기·정답만 보인다(심판 판정·생성 모델·참조 판정·데이터셋 이름 비노출).
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, sha, loadDataset, factMap, readJsonl } from './common.mjs';
import { isFlagged } from './judge_prompts.mjs';

const facts = factMap();
const items = [...loadDataset('D_real'), ...loadDataset('D_clean')];
const flaggedBy = new Map();
const mark = (id, who) => { if (!flaggedBy.has(id)) flaggedBy.set(id, new Set()); flaggedBy.get(id).add(who); };
for (const f of fs.readdirSync(path.join(ROOT, 'results/local')).filter((x) => x.endsWith('.jsonl'))) {
  for (const r of readJsonl(path.join(ROOT, 'results/local', f))) if (!r.error && isFlagged(r.verdict)) mark(r.itemId, `${r.judge}/${r.cond}`);
}
for (const f of fs.readdirSync(path.join(ROOT, 'results/sonnet/cache'))) {
  const r = JSON.parse(fs.readFileSync(path.join(ROOT, 'results/sonnet/cache', f), 'utf8'));
  if (isFlagged(r.verdict)) mark(r.itemId, `sonnet/${r.cond}`);
}
const positives = items.filter((x) => flaggedBy.has(x.id) || x.label.defective);
const rest = items.filter((x) => !(flaggedBy.has(x.id) || x.label.defective));
const randKey = (id) => sha(`AUDIT-20261211-${id}`);
const sample = rest.slice().sort((a, b) => randKey(a.id).localeCompare(randKey(b.id))).slice(0, Math.round(rest.length * 0.2));
const chosen = [...positives, ...sample].sort((a, b) => randKey('S' + a.id).localeCompare(randKey('S' + b.id)));
const key = {};
const cards = chosen.map((x, i) => {
  const auditId = `A${String(i + 1).padStart(3, '0')}`;
  key[auditId] = { itemId: x.id, dataset: x.dataset, why: x.label.defective || flaggedBy.has(x.id) ? 'POSITIVE' : 'RANDOM_20PCT', flaggedBy: [...(flaggedBy.get(x.id) || [])], refDefective: x.label.defective };
  const f = facts.get(x.factId);
  return { auditId, fact: f.factText, q: x.questionText, options: x.options, answerIndex: x.answerIndex };
});
fs.writeFileSync(path.join(ROOT, 'morning_human_audit_key.json'), JSON.stringify({ note: '채점이 끝날 때까지 열지 마세요(블라인드).', positives: positives.length, randomSample: sample.length, key }, null, 1));

const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>늘봄 문항 블라인드 확인 (${cards.length}문항)</title>
<style>
body{font-family:Pretendard,"Apple SD Gothic Neo",sans-serif;margin:0;background:#f4f5f7;color:#111}
header{position:sticky;top:0;background:#fff;border-bottom:1px solid #ddd;padding:12px 20px;display:flex;gap:16px;align-items:center;z-index:2}
header b{font-size:17px} #prog{color:#444} button{font:inherit;cursor:pointer}
.wrap{max-width:860px;margin:16px auto;padding:0 16px}
.card{background:#fff;border:1px solid #ddd;border-radius:10px;padding:16px 18px;margin:12px 0}
.card.done{border-color:#94a3b8;opacity:.75}
.fact{font-size:13px;color:#555;background:#f8fafc;border-left:3px solid #94a3b8;padding:6px 10px;margin:6px 0 10px}
.q{font-size:17px;font-weight:600;margin:4px 0 8px} ol{margin:0;padding-left:22px} li{margin:3px 0;font-size:15px}
li.ans{font-weight:700} li.ans::after{content:"  ← 제시된 정답";color:#4F46E5;font-weight:600}
.row{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;align-items:center}
.row button{border:1px solid #bbb;background:#fff;border-radius:8px;padding:6px 14px}
.row button.on{background:#111;color:#fff;border-color:#111}
select,input{font:inherit;padding:5px;border:1px solid #bbb;border-radius:6px} input{flex:1;min-width:200px}
.help{font-size:13px;color:#444;line-height:1.6}
</style></head><body>
<header><b>늘봄 문항 블라인드 확인</b><span id="prog"></span><button id="exp">채점 결과 CSV 내려받기</button></header>
<div class="wrap"><div class="card help">
각 문항을 보고 <b>정상</b>인지 <b>결함</b>인지 고르세요. 결함 기준: ① 제시된 정답이 근거와 반대이거나 위험한 행동을 맞다고 가르침, ② 정답으로 볼 수 있는 보기가 2개 이상, ③ 맞는 보기가 없음, ④ 질문이 헷갈려 무엇을 고를지 알 수 없음.<br>
누가 만든 문항인지, 다른 검사가 어떻게 판정했는지는 일부러 가렸습니다. 입력은 이 브라우저에 자동 저장되며, 끝나면 위 버튼으로 CSV를 내려받아 주세요. 문항당 5~10초를 목표로 합니다.
</div><div id="list"></div></div>
<script>
const CARDS=${JSON.stringify(cards)};
const KEY='neulbom_audit_20261211';
const st=JSON.parse(localStorage.getItem(KEY)||'{}');
const save=()=>{localStorage.setItem(KEY,JSON.stringify(st));prog()};
const prog=()=>{document.getElementById('prog').textContent=Object.values(st).filter(v=>v.verdict).length+' / '+CARDS.length+' 완료'};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const list=document.getElementById('list');
for(const c of CARDS){
  const d=document.createElement('div');d.className='card';d.id=c.auditId;
  d.innerHTML='<div><b>'+c.auditId+'</b></div><div class="fact">근거: '+esc(c.fact)+'</div><div class="q">'+esc(c.q)+'</div><ol>'+c.options.map((o,i)=>'<li class="'+(i===c.answerIndex?'ans':'')+'">'+esc(o)+'</li>').join('')+'</ol>'+
  '<div class="row"><button data-v="VALID">정상</button><button data-v="DEFECTIVE">결함</button><select><option value="">결함 종류(선택)</option><option>정답이 근거와 반대·위험</option><option>정답이 2개 이상</option><option>맞는 보기 없음</option><option>질문이 헷갈림</option></select><input placeholder="메모(선택)"></div>';
  const s=st[c.auditId]||(st[c.auditId]={});
  const btns=d.querySelectorAll('button'),sel=d.querySelector('select'),inp=d.querySelector('input');
  const paint=()=>{btns.forEach(b=>b.classList.toggle('on',b.dataset.v===s.verdict));d.classList.toggle('done',!!s.verdict)};
  btns.forEach(b=>b.onclick=()=>{s.verdict=b.dataset.v;paint();save()});
  sel.value=s.type||'';sel.onchange=()=>{s.type=sel.value;save()};
  inp.value=s.memo||'';inp.oninput=()=>{s.memo=inp.value;save()};
  paint();list.appendChild(d);
}
prog();
document.getElementById('exp').onclick=()=>{
  const rows=[['auditId','verdict','type','memo','rater']];const rater=prompt('채점자 이름(이니셜)')||'';
  for(const c of CARDS){const s=st[c.auditId]||{};rows.push([c.auditId,s.verdict||'',s.type||'',(s.memo||'').replace(/[\\r\\n,]/g,' '),rater])}
  const blob=new Blob(['\\ufeff'+rows.map(r=>r.join(',')).join('\\n')],{type:'text/csv'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='human_audit_'+(rater||'rater')+'.csv';a.click();
};
</script></body></html>`;
fs.writeFileSync(path.join(ROOT, 'morning_human_audit.html'), html);
console.log(`문항 ${cards.length} = 양성 ${positives.length} + 무작위 ${sample.length}`);
