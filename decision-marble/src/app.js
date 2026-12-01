(function () {
  'use strict';
  const {MarbleRace, COLORS, validateChoices} = DecisionPhysics;
  const $ = id => document.getElementById(id);
  const STORAGE_KEY = 'lucky-drop.v1';
  const PRESETS = {
    food: {question: '今天，吃点什么？', options: ['火锅', '烧烤', '日料', '汉堡', '麻辣烫', '随便吃点']},
    evening: {question: '今晚，干点什么？', options: ['看一部电影', '打两把游戏', '出去散个步', '读几页书', '找朋友聊天', '早点睡觉']},
    weekend: {question: '周末，去哪里玩？', options: ['逛逛公园', '找家咖啡馆', '去看展览', '城市漫步', '骑车兜风', '宅家也不错']}
  };
  let state = {question: PRESETS.food.question, options: [...PRESETS.food.options], history: [], sound: false, speed: 1};
  let storageAvailable = true, toastTimer, lastResult = null, handled = false, audio = null, lastNote = 0;
  const race = new MarbleRace();
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (saved && typeof saved === 'object') {
      if (typeof saved.question === 'string') state.question = Array.from(saved.question).slice(0, 40).join('');
      if (Array.isArray(saved.options) && saved.options.length >= 2 && saved.options.length <= 12 && saved.options.every(x => typeof x === 'string' && Array.from(x).length <= 24)) state.options = saved.options;
      if (Array.isArray(saved.history)) state.history = saved.history.filter(h => h && typeof h.label === 'string' && Array.from(h.label).length <= 24 && typeof h.question === 'string' && h.question.length <= 80 && Number.isFinite(h.time) && Number.isFinite(new Date(h.time).getTime()) && Number.isFinite(h.seconds) && h.seconds >= 0 && COLORS.includes(h.color)).slice(0, 8);
      state.sound = saved.sound === true; state.speed = saved.speed === 2 ? 2 : 1;
    }
  } catch (_) { storageAvailable = false; }
  let shared = false;
  try {
    const params = new URLSearchParams(location.search);
    if (params.has('choices')) {
      const choices = JSON.parse(params.get('choices'));
      if (!validateChoices(choices)) { state.options = choices.map(c => c.trim()); state.question = Array.from(params.get('question') || '这次，选哪一个？').slice(0, 40).join(''); shared = true; }
    }
  } catch (_) { /* Invalid links leave the current choices intact. */ }
  function save() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) { storageAvailable = false; } }
  function toast(message) { $('toast').textContent = message; $('toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3200); }
  function announce(message) { $('announcer').textContent = message; }
  function updatePreset() {
    document.querySelectorAll('[data-preset]').forEach(b => { b.classList.toggle('active', JSON.stringify(state.options) === JSON.stringify(PRESETS[b.dataset.preset].options)); });
  }
  function editChanged() {
    $('validation').textContent = '';
    $('result-card').hidden = true; lastResult = null;
    race.preview(state.options); $('board-hint').hidden = false;
    $('arena-status').textContent = '弹珠已就位'; $('race-tag').textContent = 'READY TO ROLL';
    $('elapsed').textContent = '等待一个小决定'; $('launch-label').textContent = '发射弹珠';
    updatePreset(); save();
  }
  function renderOptions(focusIndex) {
    const list = $('option-list'); list.replaceChildren();
    state.options.forEach((text, index) => {
      const row = document.createElement('div'); row.className = 'option-row'; row.style.setProperty('--option-color', COLORS[index]);
      const number = document.createElement('span'); number.className = 'option-number'; number.textContent = index + 1; number.setAttribute('aria-hidden', 'true');
      const input = document.createElement('input'); input.className = 'option-input'; input.type = 'text'; input.value = text; input.maxLength = 48; input.placeholder = '输入你的选项'; input.autocomplete = 'off'; input.setAttribute('aria-label', `选项 ${index + 1}`);
      input.addEventListener('input', () => { if (input.composing) return; commitInput(input, index); });
      input.addEventListener('compositionstart', () => { input.composing = true; });
      input.addEventListener('compositionend', () => { input.composing = false; commitInput(input, index); });
      input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (index === state.options.length - 1 && state.options.length < 12) addOption(); else list.querySelectorAll('input')[(index + 1) % state.options.length].focus(); } });
      const remove = document.createElement('button'); remove.className = 'remove-option'; remove.type = 'button'; remove.textContent = '×'; remove.setAttribute('aria-label', `删除选项 ${index + 1}`); remove.disabled = state.options.length <= 2;
      remove.addEventListener('click', () => { if (race.mode === 'running' || state.options.length <= 2) return; state.options.splice(index, 1); renderOptions(Math.min(index, state.options.length - 1)); editChanged(); });
      row.append(number, input, remove); list.append(row);
    });
    $('option-count').textContent = state.options.length; $('add-option').disabled = state.options.length >= 12;
    if (focusIndex !== undefined) list.querySelectorAll('input')[focusIndex]?.focus();
  }
  function commitInput(input, index) { input.value = Array.from(input.value).slice(0, 24).join(''); state.options[index] = input.value; editChanged(); }
  function addOption() { if (race.mode === 'running' || state.options.length >= 12) return; state.options.push(''); renderOptions(state.options.length - 1); editChanged(); }
  function setLocked(locked) {
    document.querySelectorAll('.option-input, .preset, #question, #speed').forEach(el => { el.disabled = locked; });
    document.querySelectorAll('.remove-option').forEach(el => { el.disabled = locked || state.options.length <= 2; });
    $('add-option').disabled = locked || state.options.length >= 12; $('launch').disabled = locked; $('stop').hidden = !locked;
    $('status-light').classList.toggle('running', locked);
  }
  function ensureAudio() {
    if (!state.sound) return;
    try { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) { state.sound = false; renderSound(); toast('这个浏览器暂不支持音效，弹珠照常出发。'); return; } audio ||= new AC(); if (audio.state === 'suspended') audio.resume().catch(() => {}); } catch (_) { state.sound = false; renderSound(); }
  }
  function note(frequency, duration = .06, volume = .025, offset = 0) {
    if (!state.sound || !audio || audio.state !== 'running') return;
    const oscillator = audio.createOscillator(), gain = audio.createGain(), t = audio.currentTime + offset;
    oscillator.type = 'sine'; oscillator.frequency.setValueAtTime(frequency, t); gain.gain.setValueAtTime(volume, t); gain.gain.exponentialRampToValueAtTime(.001, t + duration); oscillator.connect(gain); gain.connect(audio.destination); oscillator.start(t); oscillator.stop(t + duration + .01);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
  }
  race.onHit = (speed, id) => { if (!audio || audio.currentTime - lastNote < .055) return; lastNote = audio.currentTime; note(430 + id * 63 + Math.min(speed, 300), .06, .013); };
  function randomSeed() { if (window.crypto?.getRandomValues) return crypto.getRandomValues(new Uint32Array(1))[0]; return Math.floor(Math.random() * 4294967296); }
  function launch() {
    if (race.mode === 'running') return;
    const error = validateChoices(state.options);
    if (error) { $('validation').textContent = error; const emptyIndex = state.options.findIndex(s => !s.trim()); if (emptyIndex >= 0) $('option-list').querySelectorAll('input')[emptyIndex].focus(); return; }
    state.options = state.options.map(s => s.trim()); save(); renderOptions();
    $('result-card').hidden = true; $('board-hint').hidden = true; $('validation').textContent = ''; lastResult = null; handled = false;
    renderer.particles = []; renderer.accumulator = 0; renderer.lastTime = null; renderer.speed = state.speed;
    race.start(state.options, randomSeed()); setLocked(true); ensureAudio();
    $('arena-status').textContent = '命运滚动中…'; $('race-tag').textContent = 'LET GRAVITY DECIDE'; $('launch-label').textContent = '弹珠正在替你纠结…'; announce(`${state.options.length} 颗弹珠出发了，最先到终点的选项获胜。`);
    if (matchMedia('(max-width: 740px)').matches) document.querySelector('.arena').scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start'});
  }
  function finish() {
    handled = true; setLocked(false);
    const winner = race.winner;
    lastResult = {label: winner.label, id: winner.id, color: winner.color, question: state.question.trim() || '这次，选哪一个？', time: Date.now(), seconds: race.time};
    state.history.unshift({...lastResult}); state.history = state.history.slice(0, 8); save(); renderHistory();
    $('result-name').textContent = winner.label; $('result-card').style.setProperty('--winner-color', winner.color);
    $('result-detail').textContent = `${winner.id + 1} 号弹珠 · ${race.time.toFixed(2)} 秒率先抵达终点`;
    $('result-card').hidden = false; $('exclude').disabled = state.options.length <= 2;
    $('exclude').title = state.options.length <= 2 ? '至少保留两个选项，才能继续比赛' : '移除本次获胜选项并立即重新开始';
    $('arena-status').textContent = '答案已经揭晓'; $('race-tag').textContent = 'A LITTLE DECISION, MADE'; $('launch-label').textContent = '再发射一次';
    $('elapsed').textContent = `${race.time.toFixed(2)} s · ${winner.id + 1} 号弹珠获胜`;
    renderer.celebrate(winner.color); [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => note(f, .18, .035, i * .09));
    announce(`就决定是${winner.label}了！用时 ${race.time.toFixed(2)} 秒。`); $('again').focus({preventScroll:true});
  }
  const renderer = new BoardRenderer($('board'), race, () => {
    if (race.mode === 'running') $('elapsed').textContent = `${race.time.toFixed(1)} s · 看看谁先到`;
    else if (race.mode === 'finished' && !handled) finish();
    else if (race.mode === 'timeout' && !handled) { handled = true; setLocked(false); $('arena-status').textContent = '弹珠卡住啦，再来一局'; $('race-tag').textContent = 'TRY ANOTHER ROLL'; $('launch-label').textContent = '重新发射'; toast('这局弹珠有点害羞，没有选出结果。再滚一次吧。'); announce('本局未选出结果，请重新发射。'); }
  });
  function renderHistory() {
    const list = $('history-list'); list.replaceChildren(); $('clear-history').hidden = !state.history.length;
    if (!state.history.length) { const p = document.createElement('p'); p.className = 'history-empty'; p.textContent = '还没有决定。第一颗弹珠，等你来发射。'; list.append(p); return; }
    for (const item of state.history.slice(0, 6)) {
      const entry = document.createElement('div'); entry.className = 'history-item'; entry.title = `${item.question} ${item.label}`;
      const dot = document.createElement('span'); dot.className = 'history-dot'; dot.style.background = item.color;
      const name = document.createElement('span'); name.className = 'history-label'; name.textContent = item.label;
      const time = document.createElement('time'); time.className = 'history-time'; time.dateTime = new Date(item.time).toISOString(); time.textContent = new Date(item.time).toLocaleTimeString('zh-CN', {hour: '2-digit', minute: '2-digit', hour12: false});
      entry.append(dot, name, time); list.append(entry);
    }
  }
  function renderSound() { $('sound-toggle').setAttribute('aria-pressed', String(state.sound)); $('sound-label').textContent = state.sound ? '音效开' : '音效关'; $('sound-toggle').title = state.sound ? '关闭碰撞音效' : '开启碰撞音效'; }
  async function copy(text, success) {
    try { if (!navigator.clipboard?.writeText) throw new Error('fallback'); await navigator.clipboard.writeText(text); toast(success); }
    catch (_) {
      const previous = document.activeElement, textarea = document.createElement('textarea'); textarea.value = text; textarea.style.cssText = 'position:fixed;top:0;left:-9999px'; document.body.append(textarea); textarea.select();
      let copied = false; try { copied = document.execCommand('copy'); } catch (_) { /* Permission denied. */ } textarea.remove(); previous?.focus({preventScroll:true}); toast(copied ? success : '没能自动复制，请在浏览器中允许剪贴板访问后再试。');
    }
  }
  $('question').value = state.question; $('question').addEventListener('input', e => { state.question = e.target.value; editChanged(); });
  $('speed').value = state.speed; $('speed').addEventListener('change', e => { state.speed = Number(e.target.value); save(); });
  $('add-option').addEventListener('click', addOption); $('launch').addEventListener('click', launch); $('again').addEventListener('click', launch);
  $('stop').addEventListener('click', () => { handled = true; setLocked(false); editChanged(); renderer.particles = []; announce('本局已停止，没有选出结果。'); $('launch').focus({preventScroll:true}); });
  $('exclude').addEventListener('click', () => { if (!lastResult || state.options.length <= 2) return; state.options.splice(lastResult.id, 1); renderOptions(); editChanged(); launch(); });
  $('close-result').addEventListener('click', () => { $('result-card').hidden = true; $('launch').focus({preventScroll:true}); });
  $('copy-result').addEventListener('click', () => { if (lastResult) copy(`🎱 ${lastResult.question}\n弹珠替我选了：${lastResult.label}\n${lastResult.seconds.toFixed(2)} 秒，让纠结落地。`, '这个小决定，复制好啦。'); });
  $('clear-history').addEventListener('click', () => { state.history = []; save(); renderHistory(); toast('小决定清空了，下一局重新开始。'); });
  $('sound-toggle').addEventListener('click', () => { state.sound = !state.sound; renderSound(); ensureAudio(); save(); if (state.sound) note(700, .08, .025); });
  $('share-button').addEventListener('click', () => {
    if (validateChoices(state.options)) { toast('先把选项填好，再分享给朋友吧。'); return; }
    if (location.protocol === 'file:') { copy(`${state.question}\n${state.options.map((s, i) => `${i + 1}. ${s}`).join('\n')}`, '选项清单复制好了，发给朋友吧。'); return; }
    const url = new URL(location.href); url.hash = ''; url.search = ''; url.searchParams.set('question', state.question); url.searchParams.set('choices', JSON.stringify(state.options.map(s => s.trim()))); copy(url.href, '带着这组选项的链接，复制好啦。');
  });
  document.querySelectorAll('[data-preset]').forEach(b => { b.addEventListener('click', () => { if (race.mode === 'running') return; const preset = PRESETS[b.dataset.preset]; state.question = preset.question; state.options = [...preset.options]; $('question').value = state.question; renderOptions(); editChanged(); }); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !$('result-card').hidden) { $('result-card').hidden = true; $('launch').focus({preventScroll:true}); return; }
    if (e.code === 'Space' && !e.repeat && !e.isComposing && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest('input, textarea, select, button, a, [contenteditable]')) { e.preventDefault(); launch(); }
  });
  renderOptions(); renderHistory(); renderSound(); updatePreset(); race.preview(state.options);
  if (shared) { save(); toast('朋友的纠结已送达，滚一局看看吧。'); }
  else if (!storageAvailable) toast('本地记忆暂不可用，这一局仍能照常玩。');
})();
