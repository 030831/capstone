/* theme_engine_v3.js - 바닐라 JS 테마 전환 엔진 (브라우저/Node 양쪽에서 로드 가능) */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ThemeEngine = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var THEMES = [
    { id: "linear-crisp", alias: "A", name: "A: Linear Crisp", description: "날카롭고 미니멀한 무채색 + 인디고 포인트" },
    { id: "toss-clean-airy", alias: "B", name: "B: Toss Clean Airy", description: "밝고 여백이 넓으며 둥글고 친근한 스타일" },
    { id: "magicschool-studio", alias: "C", name: "C: MagicSchool Studio", description: "따뜻하고 교육적인 느낌, 부드러운 그라데이션" },
    { id: "classdojo-tactile", alias: "D", name: "D: ClassDojo Tactile", description: "놀이처럼 굵고 대비가 높으며 눌리는 입체감" },
    { id: "classic", alias: "classic", name: "classic", description: "호환용 기본값, 중립적이고 안전한 스타일" }
  ];

  function ThemeEngine(options) {
    options = options || {};
    this.storageKey = options.storageKey || "capstone.theme.v3";
    this.defaultTheme = options.defaultTheme || "classic";
    this.target = options.target || (typeof document !== "undefined" ? document.documentElement : null);
    this.storage = options.storage !== undefined ? options.storage : this._detectStorage();
    this._listeners = [];
    this._current = null;

    var saved = this._read();
    this.setTheme(this._resolve(saved) || this._resolve(this.defaultTheme) || "classic", { persist: false });
  }

  ThemeEngine.prototype._detectStorage = function () {
    try {
      if (typeof localStorage !== "undefined") return localStorage;
    } catch (e) { /* 접근 차단 환경 */ }
    return null;
  };

  ThemeEngine.prototype._read = function () {
    try { return this.storage ? this.storage.getItem(this.storageKey) : null; }
    catch (e) { return null; }
  };

  ThemeEngine.prototype._write = function (value) {
    try { if (this.storage) this.storage.setItem(this.storageKey, value); }
    catch (e) { /* 저장 실패는 무시 (시크릿 모드 등) */ }
  };

  /** id 또는 별칭(A/B/C/D)을 정식 id로 바꾼다. 모르는 값이면 null. */
  ThemeEngine.prototype._resolve = function (name) {
    if (!name) return null;
    var key = String(name).toLowerCase();
    for (var i = 0; i < THEMES.length; i++) {
      if (THEMES[i].id === key || THEMES[i].alias.toLowerCase() === key) return THEMES[i].id;
    }
    return null;
  };

  ThemeEngine.prototype.setTheme = function (themeName, opts) {
    var id = this._resolve(themeName);
    if (!id) throw new Error("알 수 없는 테마: " + themeName);
    var persist = !(opts && opts.persist === false);
    var previous = this._current;
    this._current = id;
    if (this.target && this.target.setAttribute) this.target.setAttribute("data-theme", id);
    if (persist) this._write(id);
    if (previous !== id) {
      for (var i = 0; i < this._listeners.length; i++) {
        try { this._listeners[i](id, previous); } catch (e) { /* 한 리스너 오류가 다른 리스너를 막지 않게 한다 */ }
      }
    }
    return id;
  };

  ThemeEngine.prototype.getTheme = function () { return this._current; };

  ThemeEngine.prototype.getAvailableThemes = function () {
    return THEMES.map(function (t) { return { id: t.id, alias: t.alias, name: t.name, description: t.description }; });
  };

  /** 콜백 등록. 해제 함수를 돌려준다. */
  ThemeEngine.prototype.onThemeChange = function (callback) {
    if (typeof callback !== "function") throw new TypeError("callback은 함수여야 합니다");
    var list = this._listeners;
    list.push(callback);
    return function unsubscribe() {
      var idx = list.indexOf(callback);
      if (idx >= 0) list.splice(idx, 1);
    };
  };

  ThemeEngine.THEMES = THEMES;
  return ThemeEngine;
});
