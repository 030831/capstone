// 학생 앱 음성 읽어주기(Web Speech API). 지원하지 않는 환경에서는 조용히 무시합니다.

export function isTtsAvailable() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

export function stopSpeaking() {
  if (!isTtsAvailable()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // 일부 헤드리스·제한 브라우저에서 무시
  }
}

export function speakKorean(text) {
  const clean = String(text || '').trim();
  if (!clean || !isTtsAvailable()) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = 'ko-KR';
    utter.rate = 0.92;
    window.speechSynthesis.speak(utter);
  } catch {
    // 무시
  }
}
