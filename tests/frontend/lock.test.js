const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const P = require('../../frontend/js/pace.js');

const source = fs.readFileSync('frontend/js/teleprompter.js', 'utf8');

function setup() {
  const text = 'A tecnologia transforma a maneira como nos comunicamos. Nossa solução acompanha cada apresentação.';
  const elements = new Map();
  const $ = (id) => {
    if (!elements.has(id)) elements.set(id, { textContent: '', hidden: false });
    return elements.get(id);
  };
  $('#lock-recovery').hidden = true;
  let now = 1000;
  const context = {
    P, ui: { $ }, lock: { on: true },
    el: { stage: { classList: { toggle() {} } } },
    Date: { now: () => now },
    st: { off: false, started: true, running: true },
    prefs: { lockRecovery: true, lockStrategy: 'original', lockClock: true, lockAlerts: true },
    auto: { on: true, lastWord: 0, localPos: 0, missedSince: null, missedWords: 0, spoken: [], times: [] },
    script: { blocks: [{ text }] }, scriptWords: P.words(text), blockStart: [0],
    blockRange: () => [0, P.words(text).length],
    voiceTracked: () => false, following: () => false,
    renderBridge() {}, renderSpeed() {}, renderRail() {}
  };
  vm.createContext(context);
  for (const [start, end] of [
    ['  function feedWords(', '  /* Voz pelo reconhecimento'],
    ['  function setOffScript(', "  ui.$('#lock-resume').addEventListener"],
    ['  function renderLockTiming(', '  /* ---------------- ajustes de leitura']
  ]) {
    vm.runInContext(source.slice(source.indexOf(start), source.indexOf(end)), context);
  }
  return { $, context, feed(text, at) { now = at; context.feedWords(text, true); } };
}

test('bloqueio ignora erros breves, mostra a retomada original no desvio e limpa ao realinhar', () => {
  const { $, feed } = setup();
  feed('a tecnologia transforma', 1000);
  feed('uma frase', 2000);
  assert.equal($('#lock-recovery').hidden, true);
  feed('produtos estranhos diferentes improváveis parece futebol', 6500);
  assert.equal($('#lock-recovery').hidden, false);
  assert.match($('#lock-hint').textContent, /^Retome em “a maneira como nos comunicamos\./);
  feed('a maneira como nos comunicamos', 7500);
  assert.equal($('#lock-recovery').hidden, true);
});

test('estratégia fiel usa a posição da fala e a adaptativa usa a âncora escolhida pela ponte', () => {
  const { $, context } = setup();
  context.setOffScript(true, { text: 'Ponte da transmissão.', resumeAt: 8 }, 3);
  assert.match($('#lock-hint').textContent, /^Retome em “a maneira/);
  assert.equal(context.st.lockResumeWord, 3);
  context.prefs.lockStrategy = 'adaptativo';
  context.renderLockRecovery();
  assert.match($('#lock-hint').textContent, /Ponte da transmissão.*Retome em “Nossa solução/);
  assert.equal(context.st.lockResumeWord, 8);
  context.prefs.lockRecovery = false;
  context.renderLockRecovery();
  assert.equal($('#lock-recovery').hidden, true);
  assert.equal(context.st.lockResumeWord, null);
});

test('cronômetro e alertas podem ser desligados de forma independente', () => {
  const { $, context } = setup();
  context.prefs.lockClock = false;
  context.renderLockTiming(60, 10, '0:10');
  assert.equal($('#lock-clock').hidden, true);
  assert.match($('#lock-alert').textContent, /próximo/);
  context.renderLockTiming(60, -20, '+0:20');
  assert.match($('#lock-alert').textContent, /excedido/);
  context.prefs.lockClock = true;
  context.prefs.lockAlerts = false;
  context.renderLockTiming(60, -21, '+0:21');
  assert.equal($('#lock-clock').hidden, false);
  assert.equal($('#lock-clock').textContent, '+0:21');
  assert.equal($('#lock-alert').textContent, '');
});
