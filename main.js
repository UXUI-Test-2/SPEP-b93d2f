// LangON 소개 페이지 모션 (GSAP 3 + ScrollTrigger)
// 섹션별 연출은 아래 setup* 함수 하나씩에 모아 두었습니다.
//
// 재생 규칙
// - 섹션 윗부분 연출(스냅 장면): 스크롤이 멈춰 섹션이 화면 맨 위에 붙는 순간 처음부터 재생합니다.
// - 긴 섹션의 아랫부분 연출(스크롤 장면): 화면에 들어올 때 재생합니다.
// - 화면 밖으로 나가면 처음 상태로 되돌려, 다시 붙을 때마다 처음부터 재생합니다.
(() => {
  const { gsap, ScrollTrigger } = window;
  if (!gsap || !ScrollTrigger) {
    // CDN을 불러오지 못해도 정적 화면은 그대로 보이도록 둡니다.
    console.warn('[LangON] GSAP을 불러오지 못해 모션 없이 표시합니다.');
    return;
  }
  gsap.registerPlugin(ScrollTrigger);

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  const HEADER_HIDE_AFTER = 160;
  const TYPE_SPEED = 0.045;
  const REVEAL_STAGGER = 0.12;
  // 섹션 맨 위에서 이 비율(화면 높이 기준) 안쪽에 있는 연출은 "붙을 때" 재생합니다.
  const SNAP_ZONE = 0.85;
  // 화면 밖에서는 배경 반복 모션을 멈춰 둡니다.
  const LOOP_TOGGLE = 'play pause resume pause';
  const header = document.getElementById('gnb');

  // 헤더 그림자는 모션 설정과 관계없이 적용합니다.
  ScrollTrigger.create({
    start: 0,
    end: 'max',
    onUpdate: (self) => header.classList.toggle('is-scrolled', self.scroll() > 8),
  });

  /* ---------- 장면(scene) 관리 ---------- */

  let scenes = [];

  // tl: 등장 타임라인, anchor: 기준 요소, delay: 시작 지연, onReset: 처음 상태로 되돌릴 때 함께 정리할 것
  // early: 스크롤이 멈추길 기다리지 않고 화면에 들어오는 순간 재생합니다 (마지막 섹션처럼 끝까지 내리는 곳).
  function addScene(anchor, tl, { delay = 0, onReset, reveal = false, early = false } = {}) {
    tl.pause(0);
    const scene = { anchor, tl, delay, onReset, reveal, played: false, call: null };
    const section = anchor.closest('section') || anchor;
    const offset = anchor.getBoundingClientRect().top - section.getBoundingClientRect().top;
    scene.snap = !early && offset < window.innerHeight * SNAP_ZONE;
    // 한 번 끝난 연출은 섹션 안에서 스크롤하는 동안 그대로 유지하고,
    // 섹션 전체가 화면 밖으로 나갔을 때만 처음 상태로 되돌립니다.
    const reset = () => resetScene(scene);
    // 옆 섹션이 화면 가장자리에 살짝 걸린 정도(10% 이내)는 나간 것으로 봅니다.
    ScrollTrigger.create({ trigger: section, start: 'top 90%', end: 'bottom 10%', onLeave: reset, onLeaveBack: reset });
    if (!scene.snap) {
      const play = () => playScene(scene, 0);
      ScrollTrigger.create({ trigger: anchor, start: 'top 85%', onEnter: play, onEnterBack: play });
    }
    scenes.push(scene);
    return scene;
  }

  function playScene(scene, extraDelay) {
    if (scene.played) return;
    scene.played = true;
    scene.call = gsap.delayedCall(scene.delay + extraDelay, () => scene.tl.restart());
  }

  function resetScene(scene) {
    if (!scene.played) return;
    scene.played = false;
    if (scene.call) scene.call.kill();
    if (scene.onReset) scene.onReset();
    scene.tl.pause(0);
  }

  // 화면 아래 가장자리에 조금이라도 걸려 있으면 보이는 것으로 봅니다.
  const VISIBLE_EDGE = 24;
  const isInView = (el) => {
    const r = el.getBoundingClientRect();
    return r.top < window.innerHeight - VISIBLE_EDGE && r.bottom > 0;
  };

  // 스크롤이 멈추면(스냅이 끝나면) 화면에 보이는 장면을 재생합니다. 같은 때 시작하는 등장 효과는 위에서부터 순서대로.
  // 스크롤 장면도 멈춘 시점에 화면에 보이면 함께 재생합니다 (긴 섹션 아래쪽이 시작 화면에 살짝 걸리는 경우).
  function runSnapScenes() {
    const ready = scenes.filter((s) => !s.played && isInView(s.anchor));
    let revealIndex = 0;
    ready
      .sort((a, b) => a.anchor.getBoundingClientRect().top - b.anchor.getBoundingClientRect().top)
      .forEach((s) => {
        playScene(s, s.reveal ? revealIndex++ * REVEAL_STAGGER : 0);
      });
  }

  /* ---------- 공통 도우미 ---------- */

  // 글자를 한 자씩 span으로 나눕니다. <br>과 색이 다른 span은 그대로 둡니다.
  // 화면 읽기 프로그램은 sr-only 사본을 읽고, 글자 span은 건너뜁니다.
  function splitChars(el) {
    if (el.dataset.split) return $$('.ch', el);
    const fullText = el.textContent.replace(/\s+/g, ' ').trim();
    const walk = (node) => {
      [...node.childNodes].forEach((child) => {
        if (child.nodeType === Node.TEXT_NODE) {
          if (!child.textContent.trim()) return;
          const frag = document.createDocumentFragment();
          for (const ch of child.textContent) {
            const span = document.createElement('span');
            span.className = 'ch';
            span.setAttribute('aria-hidden', 'true');
            span.textContent = ch;
            frag.appendChild(span);
          }
          child.replaceWith(frag);
        } else if (child.nodeType === Node.ELEMENT_NODE && child.tagName !== 'BR') {
          walk(child);
        }
      });
    };
    walk(el);
    const sr = document.createElement('span');
    sr.className = 'sr-only';
    sr.textContent = fullText;
    el.appendChild(sr);
    el.dataset.split = '1';
    return $$('.ch', el);
  }

  // 타임라인 시작 시점에 글자를 숨기고, at 위치부터 한 자씩 보여 줍니다.
  function addTyping(tl, el, at, speed = TYPE_SPEED) {
    const chars = splitChars(el);
    // 재생 전에도 글자가 먼저 보이지 않도록 바로 숨기고, 처음으로 되돌릴 때를 위해 0초 지점에도 숨깁니다.
    gsap.set(chars, { visibility: 'hidden' });
    tl.set(chars, { visibility: 'hidden' }, 0);
    chars.forEach((ch, i) => tl.set(ch, { visibility: 'visible' }, at + i * speed));
    return at + chars.length * speed;
  }

  // 입력칸에 문자열을 치거나 지웁니다 (Relay 오답 연출용).
  function typeString(tl, el, from, to, at, speed) {
    const steps = [];
    if (to.startsWith(from)) {
      for (let i = from.length + 1; i <= to.length; i += 1) steps.push(to.slice(0, i));
    } else {
      for (let i = from.length - 1; i >= to.length; i -= 1) steps.push(from.slice(0, i));
    }
    steps.forEach((text, i) => tl.call(() => { el.textContent = text; }, null, at + i * speed));
    return at + steps.length * speed;
  }

  function countUp(el, at, tl) {
    const target = Number(el.dataset.count);
    const counter = { value: 0 };
    tl.fromTo(counter, { value: 0 }, {
      value: target, duration: 1.2, ease: 'power2.out',
      onUpdate: () => { el.textContent = Math.round(counter.value); },
    }, at);
  }

  // 마이크 버튼 위에 음성 스펙트럼 막대를 만듭니다.
  function buildSpectrum(phone, { barW, barH, gap }) {
    const bg = $('img[src*="mic-bg"]', phone);
    const icon = $('img[src$="-mic.svg"]', phone);
    const spectrum = document.createElement('span');
    spectrum.className = 'spectrum';
    spectrum.setAttribute('aria-hidden', 'true');
    Object.assign(spectrum.style, {
      left: bg.style.left, top: bg.style.top,
      width: `${bg.getAttribute('width')}px`, height: `${bg.getAttribute('height')}px`,
      '--bar-w': `${barW}px`, '--bar-h': `${barH}px`, '--bar-gap': `${gap}px`,
    });
    spectrum.innerHTML = '<i></i><i></i><i></i><i></i><i></i>';
    phone.appendChild(spectrum);
    return { bg, icon, spectrum, bars: $$('i', spectrum) };
  }

  // 마이크를 눌러 말하는 장면: 안내 문구 → 마이크가 스펙트럼으로 → 말한 문장이 써짐 → 원래대로. (반복)
  function micSpeakLoop(phone, opts) {
    const { bg, icon, spectrum, bars } = buildSpectrum(phone, opts);
    const hint = $$('p', phone).find((p) => p.textContent.includes('💭'));
    const spoken = document.createElement('p');
    spoken.className = 'abs en t-semi';
    spoken.textContent = opts.sentence;
    Object.assign(spoken.style, { left: hint.style.left, top: hint.style.top, fontSize: hint.style.fontSize, color: 'var(--ink)' });
    phone.appendChild(spoken);

    const tl = gsap.timeline({ repeat: -1, repeatDelay: 1.2 });
    tl.set(spectrum, { autoAlpha: 0 }, 0)
      .set(spoken, { autoAlpha: 1 }, 0)
      .to(bg, { scale: 0.86, duration: 0.15, ease: 'power2.in' }, 0.8)
      .to(bg, { scale: 1.08, duration: 0.5, ease: 'elastic.out(1, 0.5)' }, 0.95)
      .to(icon, { scale: 0.4, autoAlpha: 0, duration: 0.2 }, 0.85)
      .to(spectrum, { autoAlpha: 1, duration: 0.2 }, 1)
      .to(hint, { autoAlpha: 0, y: -6, duration: 0.25 }, 1)
      .fromTo(bars, { scaleY: 0.3 }, {
        scaleY: 'random(0.45, 1)', duration: 0.16, ease: 'sine.inOut',
        stagger: { each: 0.05, repeat: 13, yoyo: true },
      }, 1);
    const speakEnd = addTyping(tl, spoken, 1.2, 0.06);
    tl.to(spectrum, { autoAlpha: 0, duration: 0.2 }, Math.max(speakEnd, 3.2) + 0.3)
      .to(icon, { scale: 1, autoAlpha: 1, duration: 0.3, ease: 'back.out(2)' }, '<')
      .to(bg, { scale: 1, duration: 0.3 }, '<')
      .to(spoken, { autoAlpha: 0, duration: 0.3 }, '+=1.4')
      .to(hint, { autoAlpha: 1, y: 0, duration: 0.3 }, '<');

    addScene(phone, tl, { delay: opts.delay || 0 });
    return () => { spectrum.remove(); spoken.remove(); };
  }

  // 단어 카드 강조를 위에서부터 차례로 옮깁니다. (반복)
  function cycleActive(cards, anchor, delay = 1.3) {
    const setActive = (card) => cards.forEach((c) => c.classList.toggle('is-active', c === card));
    const tl = gsap.timeline({ repeat: -1 });
    cards.forEach((card, i) => tl.call(() => setActive(card), null, i * delay + 0.01));
    tl.to({}, { duration: delay }, (cards.length - 1) * delay);
    addScene(anchor, tl, { delay: 0.6, onReset: () => setActive(cards[0]) });
    return () => setActive(cards[0]);
  }

  // 대화 말풍선이 하나씩 올라오며 써지고, 마지막에 점수가 올라갑니다.
  function chatThenScore(phone, bubbleSel, scoreSel) {
    const bubbles = $$(bubbleSel, phone);
    const score = $(scoreSel, phone);
    const counter = $('[data-count]', phone);
    const tl = gsap.timeline();
    let at = 0.2;
    bubbles.forEach((b) => {
      tl.from(b, { y: 16, autoAlpha: 0, scale: 0.92, duration: 0.4, ease: 'back.out(1.8)' }, at);
      at = addTyping(tl, b, at + 0.15) + 0.25;
    });
    tl.from(score, { y: 20, autoAlpha: 0, duration: 0.5, ease: 'power3.out' }, at);
    countUp(counter, at + 0.1, tl);
    addScene(phone, tl, { delay: 0.6 });
  }

  /* ---------- 섹션별 연출 ---------- */

  function setupHeader() {
    // 아래로 스크롤하면 숨기고, 위로 올리면 다시 보여줍니다.
    const headerTween = gsap.fromTo(header, { yPercent: 0 }, { yPercent: -100, duration: 0.35, ease: 'power2.out', paused: true, immediateRender: false });
    ScrollTrigger.create({
      start: 0,
      end: 'max',
      onUpdate: (self) => {
        const shouldHide = self.direction === 1 && self.scroll() > HEADER_HIDE_AFTER;
        shouldHide ? headerTween.play() : headerTween.reverse();
      },
    });
  }

  // 1) Hero: 뒤 폰만 있다가 앞 폰이 들어오고, 폰 안 대화가 타이핑됩니다.
  //    파란 말풍선(내 대답)이 나올 때 마이크가 음성 스펙트럼으로 바뀝니다.
  function setupHero() {
    // 첫 등장(글자·뒤 폰·앞 폰)은 1.5초 안에 끝나고, 바로 폰 속 대화가 시작됩니다.
    const BACK_IN = 0.15;
    const FRONT_IN = 0.55;
    const PHONE_DURATION = 0.8;
    const CHAT_START = 1.4;

    const front = $('.hero-front');
    const phone = $('.phone', front);
    const chip = $('.chip-task', front);
    const [ask, answer] = $$('.bubble-sm', front);
    const feedback = $('.feedback', front);
    const { bg, icon, spectrum, bars } = buildSpectrum(phone, { barW: 4, barH: 30, gap: 4 });

    // 대화는 반복 타임라인입니다. intro가 앞 폰을 세운 뒤 시작시킵니다.
    // 한 바퀴(나타남 → 대화 → 피드백 → 사라짐 → 쉬는 시간)가 약 2.9초 안에 끝나도록 맞췄습니다.
    const CHAT_TYPE_SPEED = 0.012;
    const chat = gsap.timeline({ repeat: -1, repeatDelay: 0.2, paused: true });
    const chatHidden = [chip, ask, answer, feedback, spectrum, bg, icon];
    // 마이크도 처음엔 숨겨 두었다가, 내가 대답할 차례가 되면 나타납니다.
    gsap.set(chatHidden, { autoAlpha: 0 });
    chat.set(chatHidden, { autoAlpha: 0 }, 0);
    chat.fromTo(chip, { autoAlpha: 0, y: 10, scale: 0.94, transformOrigin: '0% 50%' }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.2, ease: 'power3.out' }, 0);
    let at = addTyping(chat, chip, 0.1, CHAT_TYPE_SPEED) + 0.05;
    chat.fromTo(ask, { autoAlpha: 0, scale: 0.85, transformOrigin: '0% 100%' }, { autoAlpha: 1, scale: 1, duration: 0.2, ease: 'back.out(2)' }, at);
    const micAt = addTyping(chat, ask, at + 0.05, CHAT_TYPE_SPEED) + 0.05;
    chat.fromTo([bg, icon], { autoAlpha: 0, scale: 0.5 }, { autoAlpha: 1, scale: 1, duration: 0.2, ease: 'back.out(2)' }, micAt);
    at = micAt + 0.25;

    // 내가 말하는 구간: 마이크를 누르면 아이콘이 스펙트럼으로 바뀌고, 말이 끝나면 돌아옵니다.
    chat.to(bg, { scale: 0.88, duration: 0.08, ease: 'power2.in' }, at - 0.08)
      .to(bg, { scale: 1.06, duration: 0.3, ease: 'back.out(2)' }, at)
      .to(icon, { scale: 0.4, autoAlpha: 0, duration: 0.1 }, at - 0.05)
      .to(spectrum, { autoAlpha: 1, duration: 0.1 }, at);
    chat.fromTo(answer, { autoAlpha: 0, scale: 0.85, transformOrigin: '100% 100%' }, { autoAlpha: 1, scale: 1, duration: 0.2, ease: 'back.out(2)' }, at);
    const spokenEnd = addTyping(chat, answer, at + 0.05, CHAT_TYPE_SPEED);
    const BAR_STEP = 0.1;
    chat.fromTo(bars, { scaleY: 0.3 }, {
      scaleY: 'random(0.45, 1)', duration: BAR_STEP, ease: 'sine.inOut',
      stagger: { each: 0.03, repeat: Math.max(3, Math.round((spokenEnd + 0.1 - at) / BAR_STEP)), yoyo: true },
    }, at);
    at = spokenEnd + 0.1;
    chat.to(spectrum, { autoAlpha: 0, duration: 0.1 }, at)
      .to(icon, { scale: 1, autoAlpha: 1, duration: 0.2, ease: 'back.out(2)' }, at)
      .to(bg, { scale: 1, duration: 0.2 }, at);
    at += 0.1;
    chat.fromTo(feedback, { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.25, ease: 'back.out(1.6)' }, at);
    // 피드백까지 다 보인 상태로 잠시 두었다가 사라집니다.
    chat.to([chip, ask, answer, feedback, bg, icon], { autoAlpha: 0, duration: 0.25 }, at + 0.85);

    let floats = [];
    const intro = gsap.timeline({ defaults: { ease: 'power3.out', duration: 0.7 } });
    intro
      .from('[data-hero]', { y: 40, autoAlpha: 0, stagger: 0.08 }, 0)
      .from('.hero-back', { y: 200, autoAlpha: 0, rotation: 8, duration: PHONE_DURATION }, BACK_IN)
      .from('.hero-front', { x: 140, y: 120, autoAlpha: 0, rotation: 6, duration: PHONE_DURATION }, FRONT_IN)
      .add(() => chat.play(0), CHAT_START)
      .add(() => {
        floats = [
          gsap.to('.hero-front', { y: -14, duration: 3.2, ease: 'sine.inOut', yoyo: true, repeat: -1 }),
          gsap.to('.hero-back', { y: -20, duration: 3.8, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: 0.4 }),
        ];
      });
    addScene($('.hero'), intro, {
      onReset: () => {
        floats.forEach((t) => t.kill());
        floats = [];
        chat.pause(0);
      },
    });

    // Hero 장식 원은 스크롤에 맞춰 살짝 움직입니다.
    gsap.to('.hero .deco', {
      yPercent: (i) => (i === 0 ? -18 : 14),
      ease: 'none',
      scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true },
    });
    return () => spectrum.remove();
  }

  // 공통 등장: 아래에서 올라오며 나타납니다. 같은 때 시작하는 요소는 위에서부터 순서대로 들어옵니다.
  function setupReveal() {
    $$('[data-reveal]').forEach((el) => {
      const tl = gsap.timeline();
      tl.fromTo(el, { autoAlpha: 0, y: 56 }, { autoAlpha: 1, y: 0, duration: 1, ease: 'power3.out' });
      addScene(el, tl, { reveal: true });
    });
  }

  // 2) Pain: 말풍선이 뿅 하고 튀어나온 뒤 "um… 뭐였더라…"가 써집니다.
  function setupPain() {
    $$('.pain-card').forEach((card, i) => {
      const tl = gsap.timeline();
      tl.from($('.pain-bubble', card), { scale: 0, autoAlpha: 0, rotation: -8, transformOrigin: '20% 90%', duration: 0.7, ease: 'back.out(2.2)' }, 0);
      addTyping(tl, $('.pain-quote', card), 0.45, 0.07);
      addScene(card, tl, { delay: 0.45 + i * 0.25 });
    });
  }

  // 3) How: 1번은 마이크가 스펙트럼으로 바뀌며 말하고, 2번은 표현 카드가 차례로, 3번은 대화와 점수.
  function setupHow() {
    const phones = $$('.how-step .phone');
    const cleanups = [
      micSpeakLoop(phones[0], { barW: 4, barH: 26, gap: 4, sentence: 'Can we push it back?', delay: 0.6 }),
    ];
    const cards = $$('.word-card', phones[1]);
    const cardsIn = gsap.timeline();
    cardsIn.from(cards, { x: -24, autoAlpha: 0, duration: 0.5, ease: 'power3.out', stagger: 0.12 });
    addScene(phones[1], cardsIn, { delay: 0.5 });
    cleanups.push(cycleActive(cards, phones[1]));
    chatThenScore(phones[2], '.chat-sm', '.score-card');
    return cleanups;
  }

  // 4) AI Chat: 오브 안 LangON BI가 "답변 보내는 중"으로 바뀌고,
  //    그 상태에서 흰 말풍선이 왼쪽 위부터 하나씩 투명도 0 → 100으로 나타난 뒤 천천히 둥둥 뜹니다.
  function setupChat() {
    const stage = $('.chat-stage');
    const logo = $('.chat-logo', stage);
    const status = $('.chat-status', stage);
    const orb = $('.chat-orb', stage);
    const topic = $('.chat-topic', stage);
    const [leftBubble, rightTop, rightBottom] = $$('.chat-bubble', stage);
    const hint = $('.chat-hint', stage);
    const whites = [topic, leftBubble, rightTop, rightBottom];
    const BUBBLE_GAP = 0.6;
    const SWITCH_AT = 1.4;
    const BUBBLES_AT = SWITCH_AT + 0.9;

    gsap.set([logo, status, ...whites, hint], { autoAlpha: 0 });
    let loops = [];
    const tl = gsap.timeline();
    tl.fromTo(logo, { scale: 0.7, autoAlpha: 0, filter: 'blur(0px)' }, { scale: 1, autoAlpha: 1, duration: 0.8, ease: 'back.out(1.6)' }, 0)
      .to(orb, { scale: 0.92, duration: 0.35, ease: 'power2.in' }, SWITCH_AT)
      .to(logo, { scale: 0.6, autoAlpha: 0, filter: 'blur(6px)', duration: 0.45, ease: 'power2.in' }, SWITCH_AT)
      .to(orb, { scale: 1, duration: 0.8, ease: 'elastic.out(1, 0.5)' }, SWITCH_AT + 0.35)
      .fromTo(status, { autoAlpha: 0, scale: 0.8, filter: 'blur(6px)' }, { autoAlpha: 1, scale: 1, filter: 'blur(0px)', duration: 0.6, ease: 'back.out(1.6)' }, SWITCH_AT + 0.4);
    whites.forEach((el, i) => {
      tl.fromTo(el, { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.8, ease: 'power2.out' }, BUBBLES_AT + i * BUBBLE_GAP);
    });
    const hintAt = BUBBLES_AT + whites.length * BUBBLE_GAP;
    tl.fromTo(hint, { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.8, ease: 'power2.out' }, hintAt)
      .add(() => {
        loops = [
          gsap.to(whites, { y: -10, duration: 1.6, ease: 'sine.inOut', stagger: { each: 0.5, repeat: -1, yoyo: true } }),
          gsap.to(orb, { scale: 1.04, duration: 2.2, ease: 'sine.inOut', yoyo: true, repeat: -1 }),
        ];
      }, hintAt + 0.4);
    addScene(stage, tl, {
      delay: 0.3,
      onReset: () => { loops.forEach((t) => t.kill()); loops = []; },
    });
    gsap.to('.dots i', { opacity: 0.2, duration: 0.5, stagger: { each: 0.18, repeat: -1, yoyo: true } });
  }

  // 5) Relay: 입력칸에 틀린 답을 쳤다가 강한 피드백 후 다시 맞게 치고, 필은 벽돌처럼 쌓입니다.
  function setupRelay() {
    const input = $('.review-input');
    const typed = $('.review-typed', input);
    const note = $('.review-feedback');
    const WRONG = 'the paper';
    const RIGHT = 'the documents?';
    const showNote = (text, state) => {
      note.textContent = text;
      note.classList.remove('is-wrong', 'is-right');
      note.classList.add(state);
    };
    const reset = () => {
      typed.textContent = '';
      input.classList.remove('is-wrong', 'is-right');
    };

    const tl = gsap.timeline({ repeat: -1, repeatDelay: 1.6 });
    tl.call(reset, null, 0.01).set(note, { autoAlpha: 0 }, 0);
    let at = typeString(tl, typed, '', WRONG, 0.6, 0.09);
    // 오답: 빨간 테두리 + 흔들림 + 아래 "다시 고민해 보세요."
    tl.call(() => { input.classList.add('is-wrong'); showNote('다시 고민해 보세요.', 'is-wrong'); }, null, at + 0.2)
      .fromTo(input, { x: 0 }, { x: 10, duration: 0.06, ease: 'none', repeat: 7, yoyo: true, immediateRender: false }, at + 0.2)
      .fromTo(note, { autoAlpha: 1, x: 0 }, { x: 6, duration: 0.06, ease: 'none', repeat: 7, yoyo: true, immediateRender: false }, at + 0.2)
      .set([input, note], { x: 0 }, at + 0.7);
    at = typeString(tl, typed, WRONG, '', at + 1.5, 0.04);
    tl.to(note, { autoAlpha: 0, duration: 0.2 }, at - 0.3)
      .call(() => input.classList.remove('is-wrong'), null, at);
    at = typeString(tl, typed, '', RIGHT, at + 0.3, 0.08);
    // 정답: 민트 테두리 + "정답입니다!"
    tl.call(() => { input.classList.add('is-right'); showNote('정답입니다!', 'is-right'); }, null, at + 0.1)
      .fromTo(note, { autoAlpha: 0, scale: 0.7, transformOrigin: '100% 50%' }, { autoAlpha: 1, scale: 1, duration: 0.45, ease: 'back.out(2.4)', immediateRender: false }, at + 0.1)
      .to({}, { duration: 2 }, at + 0.1);
    addScene(input, tl, { delay: 0.6, onReset: reset });

    // 아래 필부터 위에서 떨어져 쌓입니다. 필 자체의 기울기는 건드리지 않도록 바깥 wrap을 움직입니다.
    const bricks = gsap.timeline();
    bricks.from('.relay-right .pill-wrap', {
      y: -420, autoAlpha: 0, rotation: (i) => (i % 2 ? 7 : -7),
      duration: 0.9, ease: 'bounce.out', stagger: { each: 0.28, from: 'end' },
    }, 0)
      .from('.flow-arrow', { autoAlpha: 0, scale: 0.5, duration: 0.45, ease: 'back.out(2)', stagger: 0.15 }, '>-0.1')
      .from('.relay-note', { autoAlpha: 0, duration: 0.5 }, '<');
    addScene($('.relay-right'), bricks, { delay: 0.3 });

    return () => { reset(); note.textContent = ''; note.classList.remove('is-wrong', 'is-right'); };
  }

  // 6) Guided: 폰 속 말풍선이 써지고, 가이드챗 버튼은 둥둥 떠 있습니다.
  function setupGuided() {
    const phones = $$('.stepper .phone');
    const cleanups = [
      micSpeakLoop(phones[0], { barW: 3, barH: 20, gap: 3, sentence: 'Can we push it back?', delay: 0.6 }),
      cycleActive($$('.word-card-sm', phones[1]), phones[1]),
    ];
    chatThenScore(phones[2], '.chat-xs', '.score-card-sm');

    $$('.stepper-pill').forEach((pill, i) => {
      const tl = gsap.timeline();
      tl.from(pill, { scale: 0.7, autoAlpha: 0, transformOrigin: '0% 50%', duration: 0.45, ease: 'back.out(2)' }, 0);
      addTyping(tl, pill, 0.25, 0.035);
      addScene(pill, tl, { delay: 0.5 + i * 0.2 });
    });

    gsap.to('.btn-float', { y: -10, duration: 1.4, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    return cleanups;
  }

  // 7) Review: 사진이 가로로 꽉 찼다가 제자리로 줄어들고, 태그·말풍선·라인·문구가 이어집니다.
  function setupReview() {
    // 시안 좌표 (review-pill 안 기준) — 사진이 필 전체를 덮는 배율과 기준점을 계산합니다.
    const PILL = { w: 1600, h: 979 };
    const PHOTO = { x: 147, y: 377, w: 735, h: 390 };
    const cover = Math.max(PILL.w / PHOTO.w, PILL.h / PHOTO.h);
    const originX = (PHOTO.x + (cover * PHOTO.w - PILL.w) / 2) / (cover - 1);
    const originY = PHOTO.y / (cover - 1);

    const pill = $('.review-pill');
    const photo = $('.review-photo', pill);
    const tag = $('.review-tag', pill);
    const bubble = $('.key-bubble', pill);
    const [gradLeft, gradRight] = $$('.review-grad', pill);
    const line = $('.review-line', pill);

    let bob = null;
    const tl = gsap.timeline();
    tl.from(pill, { y: 80, duration: 1, ease: 'power3.out' }, 0)
      // 사진이 꽉 찬 상태에서 0.8초 만에 빠르게 제자리로 줄어듭니다.
      .fromTo(photo, { scale: cover, transformOrigin: `${originX}px ${originY}px` }, { scale: 1, duration: 0.8, ease: 'power3.inOut' }, 0.2)
      .fromTo(tag, { autoAlpha: 0, x: -40 }, { autoAlpha: 1, x: 0, duration: 0.6, ease: 'power3.out' }, 0.8)
      .fromTo(bubble, { autoAlpha: 0, scale: 0.6, y: 0, transformOrigin: '75% 100%' }, { autoAlpha: 1, scale: 1, duration: 0.8, ease: 'elastic.out(1, 0.55)' }, 1.1)
      .fromTo(gradLeft, { autoAlpha: 0, y: 20 }, { autoAlpha: 1, y: 0, duration: 0.6, ease: 'power3.out' }, 1.7)
      .fromTo(line, { scaleX: 0, transformOrigin: '0% 50%' }, { scaleX: 1, duration: 0.45, ease: 'power2.out' }, 1.85)
      .fromTo(gradRight, { autoAlpha: 0, y: 20 }, { autoAlpha: 1, y: 0, duration: 0.45, ease: 'power3.out' }, 2.1)
      .add(() => { bob = gsap.to(bubble, { y: -12, duration: 0.7, ease: 'sine.inOut', yoyo: true, repeat: -1 }); }, 1.9);
    addScene(pill, tl, { onReset: () => { if (bob) bob.kill(); bob = null; } });

    // 아래 기능 카드: 가운데에 모여 있다가 촤라락 펼쳐지고, 그 뒤로는 왼쪽→오른쪽으로 계속 흐릅니다.
    const FEATURE_LOOP = 2244; // 첫 카드(-164)부터 다음 바퀴 첫 카드 자리(2080)까지
    const featureTrack = $('.feature-track');
    const featureSet = $('.feature-set', featureTrack);
    const features = $$('[data-feature]', featureSet);
    const featureClone = featureSet.cloneNode(true);
    featureClone.style.left = `-${FEATURE_LOOP}px`;
    featureTrack.appendChild(featureClone);

    // GSAP 함수형 값은 (순서, 요소) 순서로 받습니다.
    const toCenter = (i, el) => 960 - (parseFloat(el.style.left) + parseFloat(el.style.width) / 2);
    let marquee = null;
    const spread = gsap.timeline();
    spread.set(featureTrack, { x: 0 }, 0)
      .fromTo(featureClone, { autoAlpha: 0 }, { autoAlpha: 0, duration: 0.01 }, 0)
      .fromTo(features, { x: toCenter, rotation: (i) => (i - 2) * 4, scale: 0.8, autoAlpha: 0 }, { autoAlpha: 1, scale: 0.86, duration: 0.35, ease: 'power1.out', stagger: 0.03 }, 0)
      .to(features, { x: 0, rotation: 0, scale: 1, duration: 0.65, ease: 'power3.out', stagger: { each: 0.04, from: 'center' } }, 0.35)
      .set(featureClone, { autoAlpha: 1 })
      .add(() => { marquee = gsap.fromTo(featureTrack, { x: 0 }, { x: FEATURE_LOOP, duration: 52, ease: 'none', repeat: -1 }); });
    // 카드는 모인 상태(이동·축소)라 위치가 바뀌므로, 움직이지 않는 페이드 레이어를 기준으로 삼습니다.
    addScene($('.feature-fade'), spread, { onReset: () => { if (marquee) marquee.kill(); marquee = null; } });

    // 8) 다양한 상황에서 활용해요: 타일은 위에서 아래로 흩뿌려지듯 등장 (기존 연출 유지)
    const tiles = gsap.timeline();
    tiles.from('[data-tile]', { y: 80, autoAlpha: 0, scale: 0.92, duration: 0.9, ease: 'power3.out', stagger: 0.1 });
    addScene($('[data-tile]'), tiles);
    gsap.to('.sparkle', { rotation: 90, duration: 8, ease: 'none', repeat: -1 });
    return () => featureClone.remove();
  }

  // 9) Domain: 캡슐이 음파처럼 왼쪽→오른쪽으로 흐르며 세로 길이가 출렁이고,
  //    카드는 왼쪽부터 아래에서 위로 올라온 뒤 뱃지가 제자리에서 한 바퀴 돕니다.
  function setupDomain() {
    const LOOP_WIDTH = 2110; // 캡슐 줄 전체 폭(-60 ~ 2040) + 간격 10
    const track = $('.capsules-track');
    const set = $('.capsule-set', track);
    const clone = set.cloneNode(true);
    clone.style.left = `-${LOOP_WIDTH}px`;
    track.appendChild(clone);

    gsap.fromTo(track, { x: 0 }, {
      x: LOOP_WIDTH, duration: 46, ease: 'none', repeat: -1,
      scrollTrigger: { trigger: '.domain', start: 'top bottom', end: 'top -60%', toggleActions: LOOP_TOGGLE },
    });
    // 세로 길이만 출렁입니다. 사진이 들어 있는 캡슐은 크기를 바꾸지 않습니다.
    $$('.capsule', track).filter((cap) => !cap.querySelector('img')).forEach((cap) => {
      gsap.to(cap, {
        scaleY: 'random(0.72, 1.14)',
        duration: 'random(0.45, 0.9)', ease: 'sine.inOut', repeat: -1, repeatRefresh: true,
        scrollTrigger: { trigger: '.domain', start: 'top bottom', end: 'top -60%', toggleActions: LOOP_TOGGLE },
      });
    });

    const cards = $$('.domain-card');
    const tl = gsap.timeline();
    const CARD_STAGGER = 0.15;
    tl.from(cards, { y: 120, autoAlpha: 0, duration: 0.8, ease: 'power3.out', stagger: CARD_STAGGER }, 0);
    const badgesAt = 0.8 + CARD_STAGGER * (cards.length - 1);
    cards.forEach((card, i) => {
      // 뱃지 이미지의 그림자 영역을 빼고, 도형 자체의 중심(가로 50%, 세로 약 41.8%)을 축으로 한 바퀴 돕니다.
      tl.fromTo($('.domain-badge img', card), { rotation: 0, transformOrigin: '50% 41.8%' }, {
        rotation: 360, duration: 1, ease: 'power2.inOut',
      }, badgesAt + i * 0.12);
    });
    addScene($('.domain-cards'), tl);

    return () => clone.remove();
  }

  // 10) Service: 뒤 배경의 LangON BI(웨이브)가 주인공입니다. 앞 로고와 글자는 은은하게만 나타납니다.
  //   - 등장: 아래 띠 → 가운데 → 위 띠 순서로 텐션 있게 튀어 올라오며, 아래에서 위로 그라데이션처럼 드러납니다.
  //   - 일렁임: 자리 잡은 뒤 띠 안의 그라데이션이 한 방향 2초씩 오갑니다.
  function setupService() {
    const section = $('.service');
    const wave = $('.service-wave', section);
    const body = $('.wave-body', wave);
    const grads = [$('#wave-grad-top', wave), $('#wave-grad-bottom', wave)];
    const items = $$('.service-content > *', section);
    const GRADIENT_SHIFT = [{ x: 420, y: -110 }, { x: -380, y: 95 }];

    // 그라데이션의 원래 좌표를 기억해 두었다가, 섹션을 벗어나면 되돌립니다.
    const gradBase = grads.map((g) => Object.fromEntries(['x1', 'y1', 'x2', 'y2'].map((k) => [k, parseFloat(g.getAttribute(k))])));

    let flows = [];
    // 그라데이션: 띠마다 반대 방향으로 오가서 빛이 엇갈리며 흐릅니다.
    const startFlows = () => {
      flows = grads.map((g, i) => {
        const base = gradBase[i];
        const d = GRADIENT_SHIFT[i];
        return gsap.fromTo(g,
          { attr: { ...base } },
          { attr: { x1: base.x1 + d.x, y1: base.y1 + d.y, x2: base.x2 + d.x, y2: base.y2 + d.y }, duration: 2, ease: 'sine.inOut', yoyo: true, repeat: -1 });
      });
    };

    const tl = gsap.timeline();
    // 웨이브: 아래에서 위로 그라데이션처럼 스르륵 드러나면서(마스크), 한 덩어리로 살짝 튕기며 올라와 자리 잡습니다.
    // 세 조각이 하나로 이어진 띠라서, 조각마다 따로 움직이면 이음새가 벌어져 보이므로 전체를 함께 움직입니다.
    tl.fromTo(wave, { '--reveal': '0%' }, { '--reveal': '160%', duration: 1.8, ease: 'power1.inOut' }, 0)
      .fromTo(body, { y: 150 }, { y: 0, duration: 1.5, ease: 'back.out(1.8)' }, 0)
      // 앞 로고와 글자는 원래처럼 은은하게만 나타납니다.
      .fromTo(items, { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.7, ease: 'power2.out', stagger: 0.1 }, 0.1)
      .add(startFlows, 1.2);
    addScene(section, tl, {
      early: true,
      onReset: () => {
        flows.forEach((t) => t.kill());
        flows = [];
        grads.forEach((g, i) => gsap.set(g, { attr: gradBase[i] }));
      },
    });
  }

  const mm = gsap.matchMedia();
  mm.add('(prefers-reduced-motion: no-preference)', () => {
    scenes = [];
    setupHeader();
    const cleanups = [setupHero()];
    setupReveal();
    setupPain();
    cleanups.push(...setupHow());
    setupChat();
    cleanups.push(setupRelay());
    cleanups.push(...setupGuided());
    cleanups.push(setupReview());
    cleanups.push(setupDomain());
    setupService();

    ScrollTrigger.addEventListener('scrollEnd', runSnapScenes);
    // 처음 열었을 때(또는 중간에서 새로고침했을 때) 보이는 장면을 바로 재생합니다.
    gsap.delayedCall(0.05, runSnapScenes);

    // 모션 줄이기로 바뀌면 JS가 만든 요소와 상태를 원래대로 돌립니다.
    return () => {
      ScrollTrigger.removeEventListener('scrollEnd', runSnapScenes);
      scenes.forEach((s) => { if (s.call) s.call.kill(); });
      scenes = [];
      cleanups.forEach((fn) => fn());
    };
  });

  // 이미지가 늦게 들어와 높이가 바뀌어도 트리거 위치를 다시 계산합니다.
  window.addEventListener('load', () => ScrollTrigger.refresh());
})();
