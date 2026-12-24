import { useEffect, useMemo, useState } from 'react';
import { Engine, compileNow } from '../src/core/index.js';
import { PRESET_NAMES } from '../src/core/layout.js';
import { en as packEn } from '../src/strings/en.js';
import { ja as packJa } from '../src/strings/ja.js';
import { ko as packKo } from '../src/strings/ko.js';
import { hans as packHans } from '../src/strings/zh-Hans.js';
import { LANG_OPTIONS, SHOWCASE_COPY, detectShowcaseLang } from './i18n.js';
import Aurora from './kit/Aurora/Aurora.jsx';
import BorderGlow from './kit/BorderGlow/BorderGlow.jsx';
import ClickSpark from './kit/ClickSpark/ClickSpark.jsx';
import Counter from './kit/Counter/Counter.jsx';
import GlareHover from './kit/GlareHover/GlareHover.jsx';
import GlitchText from './kit/GlitchText/GlitchText.jsx';
import HoldButton from './kit/HoldButton/HoldButton.jsx';
import ShinyText from './kit/ShinyText/ShinyText.jsx';
import SignalOrb from './kit/SignalOrb/SignalOrb.jsx';
import SloshGauge from './kit/SloshGauge/SloshGauge.jsx';
import SplitFlapText from './kit/SplitFlapText/SplitFlapText.jsx';
import SpotlightCard from './kit/SpotlightCard/SpotlightCard.jsx';
import { INTERACTIVE_BY_LANG, PLAYGROUND_TEMPLATES_BY_LANG, STAGE_ASSETS } from './templates.js';

const LANG_STORAGE_KEY = 'kitan:showcase:lang';
const REPO_URL = 'https://github.com/jaymoda88/Kitan';
const ENGINE_PACKS = {
  'zh-Hant': {},
  en: packEn,
  'zh-Hans': packHans,
  ja: packJa,
  ko: packKo,
};

function safeGetLangPref() {
  try {
    return window.localStorage.getItem(LANG_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

function toJsLiteral(value) {
  if (typeof value === 'function') return value.toString();
  if (Array.isArray(value)) return `[${value.map(toJsLiteral).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.entries(value).map(([k, v]) => `${JSON.stringify(k)}:${toJsLiteral(v)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function escapeScript(code) {
  return String(code).replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '\\x3C!--');
}

function escapeStyle(css) {
  return String(css).replace(/<\/(style)/gi, '<\\/$1');
}

function buildPlayableHtml({ story, css, preset, config, assets, lang }) {
  const runtimeJs = globalThis.__KITAN_RUNTIME_JS__ ?? '';
  const runtimeCss = globalThis.__KITAN_RUNTIME_CSS__ ?? '';
  const def = { ...config, lang, layout: { preset }, saves: { resume: false } };
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${String(config.title ?? 'Kitan Playground').replace(/[<&>]/g, '')}</title>
<style data-kitan>${escapeStyle(`${runtimeCss}\n${css}`)}</style>
</head>
<body>
<div id="kitan"></div>
<script>${escapeScript(runtimeJs)}</script>
<script>
(function(){
  var rt = globalThis.KitanRuntime;
  var story = rt.compileNow(${JSON.stringify(story)}, 'playground.kitan');
  var def = ${toJsLiteral(def)};
  var assets = ${JSON.stringify(assets)};
  rt.boot(def, { story: story, assets: assets, lang: ${JSON.stringify(lang)}, packs: rt.packs || {} });
})();
</script>
</body>
</html>`;
}

function readHud(E) {
  return {
    power: E.S.power,
    temp: E.S.temp,
    alarm: E.S.alarm,
    clock: E.clock.text,
    html: E.S._log.at(-1)?.html ?? '',
    menu: E.menu(),
    canBack: E.canBack,
    canForward: E.canForward,
  };
}

export default function App() {
  const [lang, setLang] = useState(() => {
    if (typeof window === 'undefined') return 'zh-Hant';
    return detectShowcaseLang({
      search: window.location.search,
      saved: safeGetLangPref(),
      languages: window.navigator.languages ?? [window.navigator.language],
    });
  });
  const copy = SHOWCASE_COPY[lang] ?? SHOWCASE_COPY.en;
  const templates = PLAYGROUND_TEMPLATES_BY_LANG[lang] ?? PLAYGROUND_TEMPLATES_BY_LANG.en;

  const [narrow, setNarrow] = useState(() => (typeof window !== 'undefined' ? window.innerWidth < 640 : false));
  useEffect(() => {
    const onResize = () => setNarrow(window.innerWidth < 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = copy.pageTitle;
  }, [lang, copy.pageTitle]);

  // ---- 1. Live Kitan Playground ----
  const [tplKey, setTplKey] = useState('stage');
  const [isEdited, setIsEdited] = useState(false);
  const [storyText, setStoryText] = useState(() => templates.stage.story);
  const [cssText, setCssText] = useState(() => templates.stage.css);
  const [preset, setPreset] = useState(() => templates.stage.preset);
  const [tab, setTab] = useState('story');
  const [mobilePreview, setMobilePreview] = useState(false);
  const [compileError, setCompileError] = useState('');
  const [srcdoc, setSrcdoc] = useState('');
  const [runSeed, setRunSeed] = useState(0);

  const selectTemplate = (key, nextLang = lang) => {
    const tpl = (PLAYGROUND_TEMPLATES_BY_LANG[nextLang] ?? PLAYGROUND_TEMPLATES_BY_LANG.en)[key];
    setTplKey(key);
    setStoryText(tpl.story);
    setCssText(tpl.css);
    setPreset(tpl.preset);
    setCompileError('');
    setIsEdited(false);
  };

  const handleLangChange = (nextLang) => {
    setLang(nextLang);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, nextLang);
    } catch {}
    try {
      if (window.location.protocol.startsWith('http')) {
        const url = new URL(window.location.href);
        url.searchParams.set('lang', nextLang);
        window.history.replaceState(null, '', url);
      }
    } catch {}
    if (!isEdited) selectTemplate(tplKey, nextLang);
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        compileNow(storyText, 'playground.kitan');
        setCompileError('');
        const tpl = templates[tplKey];
        const html = buildPlayableHtml({
          story: storyText,
          css: cssText,
          preset,
          config: tpl.config,
          assets: tplKey === 'stage' ? STAGE_ASSETS : {},
          lang,
        });
        setSrcdoc(html);
      } catch (err) {
        setCompileError(err?.message ?? String(err));
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [storyText, cssText, preset, tplKey, templates, lang, runSeed]);

  const downloadHtml = () => {
    if (!srcdoc) return;
    const blob = new Blob([srcdoc], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kitan-${tplKey}-${lang}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // ---- 2. React 套件 × Kitan 雙向狀態同步示範 ----
  const interactive = INTERACTIVE_BY_LANG[lang] ?? INTERACTIVE_BY_LANG.en;
  const engine = useMemo(() => {
    const E = new Engine(
      { ...interactive.def, story: compileNow(interactive.story, `hud-${lang}.kitan`) },
      { words: ENGINE_PACKS[lang] ?? {}, lang },
    );
    E.start(1);
    return E;
  }, [interactive, lang]);

  const [hud, setHud] = useState(() => readHud(engine));

  useEffect(() => {
    setHud(readHud(engine));
    const stop = engine.store.effect(() => setHud(readHud(engine)));
    return () => stop();
  }, [engine]);

  const jumpPreset = (name) => {
    setPreset(name);
    document.getElementById('playground')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <ClickSpark sparkColor="#e8a85c" sparkCount={8} sparkRadius={24} sparkSize={10}>
      <div className="sc-page">
        <header className="sc-nav">
          <div className="sc-nav-inner">
            <div className="sc-brand">
              <span>Kitan <span lang="ja">綺譚</span></span>
              <span className="sc-badge">v0.1.0</span>
            </div>
            <div className="sc-nav-right">
              <nav className="sc-links">
                <a href="#playground">{copy.nav.playground}</a>
                <a href="#react-hud">{copy.nav.reactHud}</a>
                <a href="#presets">{copy.nav.presets}</a>
                <a href="#compare">{copy.nav.compare}</a>
                <a href={REPO_URL} target="_blank" rel="noreferrer">{copy.nav.github}</a>
              </nav>
              <select
                className="sc-lang-select"
                aria-label={copy.langLabel}
                value={lang}
                onChange={(e) => handleLangChange(e.target.value)}
              >
                {LANG_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>{opt.label}</option>
                ))}
              </select>
            </div>
          </div>
        </header>

        {/* Hero */}
        <section className="sc-hero">
          <div className="sc-hero-aurora" aria-hidden="true">
            <Aurora colorStops={['#e8a85c', '#5ec2d8', '#142130']} height={0.62} opacity={0.7} speed={0.5} amplitude={0.85} />
          </div>
          <div className="sc-hero-inner">
            <div className="sc-eyebrow">{copy.hero.eyebrow}</div>
            <div className="sc-flap-wrap">
              <SplitFlapText
                words={copy.hero.flapWords}
                padTo={11}
                fontSize={narrow ? 20 : 38}
                tileColor="#14171f"
                textColor="#f3efe6"
                tileRadius={6}
                gap={narrow ? 3 : 5}
                cycleDelay={3200}
                glare={0.18}
              />
            </div>
            <h1 className="sc-hero-title">{copy.hero.title}</h1>
            <p className="sc-hero-sub">
              <ShinyText
                text={copy.hero.sub}
                color="#9b988e"
                shineColor="#f3efe6"
                speed={3.2}
              />
            </p>
            <div className="sc-cta-row">
              <button type="button" className="sc-btn-primary" onClick={() => document.getElementById('playground')?.scrollIntoView({ behavior: 'smooth' })}>
                {copy.hero.ctaPlayground}
              </button>
              <button type="button" className="sc-btn-ghost" onClick={() => document.getElementById('react-hud')?.scrollIntoView({ behavior: 'smooth' })}>
                {copy.hero.ctaHud}
              </button>
            </div>

            <div className="sc-metrics">
              <div className="sc-metric">
                <div className="sc-metric-num"><Counter value={511} fontSize={narrow ? 24 : 32} textColor="#f3efe6" fontWeight={600} /></div>
                <div className="sc-metric-label">{copy.hero.metrics[0]}</div>
              </div>
              <div className="sc-metric">
                <div className="sc-metric-num"><Counter value={85} suffix="%" fontSize={narrow ? 24 : 32} textColor="#e8a85c" fontWeight={600} /></div>
                <div className="sc-metric-label">{copy.hero.metrics[1]}</div>
              </div>
              <div className="sc-metric">
                <div className="sc-metric-num"><Counter value={0.075} decimals={3} suffix="ms" fontSize={narrow ? 24 : 32} textColor="#5ec2d8" fontWeight={600} /></div>
                <div className="sc-metric-label">{copy.hero.metrics[2]}</div>
              </div>
              <div className="sc-metric">
                <div className="sc-metric-num"><Counter value={0} suffix=" fps" fontSize={narrow ? 24 : 32} textColor="#f3efe6" fontWeight={600} /></div>
                <div className="sc-metric-label">{copy.hero.metrics[3]}</div>
              </div>
            </div>
          </div>
        </section>

        {/* Live Playground */}
        <section id="playground" className="sc-section">
          <div className="sc-section-head">
            <div>
              <h2>{copy.playground.title}</h2>
              <p>{copy.playground.desc}</p>
            </div>
            <HoldButton
              key={lang}
              holdTime={850}
              backgroundColor="#1c202a"
              fillColor="#e8a85c"
              textColor="#f3efe6"
              fillTextColor="#090a0d"
              doneLabel={copy.playground.holdDone}
              size="sm"
              radius={10}
              onHold={downloadHtml}
            >
              {copy.playground.holdExport}
            </HoldButton>
          </div>

          <div className="sc-toolbar">
            <div className="sc-pill-group">
              {Object.entries(templates).map(([key, item]) => (
                <button key={key} type="button" className={`sc-pill${tplKey === key ? ' is-active' : ''}`} onClick={() => selectTemplate(key)}>
                  {item.label}
                </button>
              ))}
            </div>
            <div className="sc-pill-group">
              {PRESET_NAMES.map((name) => (
                <button key={name} type="button" className={`sc-pill${preset === name ? ' is-active' : ''}`} onClick={() => setPreset(name)}>
                  {copy.playground.presetLabels[name] ?? name}
                </button>
              ))}
              <button type="button" className={`sc-pill${mobilePreview ? ' is-active' : ''}`} onClick={() => setMobilePreview((v) => !v)}>
                {mobilePreview ? copy.playground.mobileBtn : copy.playground.desktopBtn}
              </button>
              <button type="button" className="sc-pill" onClick={() => { setIsEdited(false); setRunSeed((n) => n + 1); }}>
                {copy.playground.restartBtn}
              </button>
            </div>
          </div>

          <div className="sc-playground-grid">
            <div className="sc-editor-pane">
              <div className="sc-tabs">
                <div className="sc-pill-group">
                  <button type="button" className={`sc-pill${tab === 'story' ? ' is-active' : ''}`} onClick={() => setTab('story')}>
                    story.kitan
                  </button>
                  <button type="button" className={`sc-pill${tab === 'css' ? ' is-active' : ''}`} onClick={() => setTab('css')}>
                    style.css
                  </button>
                </div>
                <span style={{ fontSize: 12, color: 'var(--sc-muted)', fontFamily: 'var(--sc-font-mono)' }}>{copy.playground.liveCompile}</span>
              </div>
              <textarea
                aria-label={tab === 'story' ? copy.playground.tabStoryAria : copy.playground.tabCssAria}
                className="sc-textarea"
                spellCheck={false}
                value={tab === 'story' ? storyText : cssText}
                onChange={(e) => {
                  setIsEdited(true);
                  if (tab === 'story') setStoryText(e.target.value);
                  else setCssText(e.target.value);
                }}
              />
              {compileError && <div className="sc-error-bar" role="alert">{compileError}</div>}
            </div>
            <div className="sc-preview-pane">
              <iframe
                title={copy.playground.iframeTitle}
                className={`sc-iframe${mobilePreview ? ' is-mobile' : ''}`}
                srcDoc={srcdoc}
              />
            </div>
          </div>
        </section>

        {/* React x Kitan Bidirectional State */}
        <section id="react-hud" className="sc-section">
          <div className="sc-section-head">
            <div>
              <h2>{copy.hud.title}</h2>
              <p>{copy.hud.desc}</p>
            </div>
          </div>

          <div className="sc-hud-grid">
            <BorderGlow
              glowColor={hud.alarm ? '8 85 60' : '36 82 62'}
              backgroundColor="#111318"
              borderRadius={16}
              colors={hud.alarm ? ['#e46c5c', '#e8a85c', '#ff9b71'] : ['#e8a85c', '#5ec2d8', '#78a2ff']}
            >
              <div className="sc-hud-panel">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                  <div>
                    <div style={{ fontSize: 12, color: 'var(--sc-muted)', fontFamily: 'var(--sc-font-mono)' }}>{copy.hud.panelEyebrow}</div>
                    <div style={{ fontSize: 18, fontWeight: 600, marginTop: 4 }}>
                      {hud.alarm || hud.power <= 25 ? (
                        <GlitchText intensity={0.4} speed={0.45} color="#ff8e7a">
                          {hud.power <= 25 ? copy.hud.lowPowerWarn : copy.hud.alarmWarn}
                        </GlitchText>
                      ) : (
                        `${copy.hud.coreClockPrefix} ${hud.clock}`
                      )}
                    </div>
                  </div>
                  <SignalOrb
                    size={58}
                    state={hud.alarm ? 'speaking' : hud.power <= 25 ? 'thinking' : 'listening'}
                    color={hud.alarm ? '#e46c5c' : '#2a7da8'}
                    highlight={hud.alarm ? '#ffb399' : '#7ec9ff'}
                  />
                </div>

                <div className="sc-gauges">
                  <div className="sc-gauge-box">
                    <SloshGauge
                      value={hud.power}
                      width={96}
                      height={168}
                      liquidColor={hud.power <= 25 ? '#e46c5c' : '#e8a85c'}
                      glassColor="#171a22"
                      unit="%"
                      ariaLabel={copy.hud.powerLabel}
                    />
                    <span className="sc-gauge-title">{copy.hud.powerLabel} {Math.round(hud.power)}%</span>
                  </div>
                  <div className="sc-gauge-box">
                    <SloshGauge
                      value={Math.round(((hud.temp - 20) / 25) * 100)}
                      width={96}
                      height={168}
                      liquidColor={hud.temp >= 38 ? '#e46c5c' : '#5ec2d8'}
                      glassColor="#171a22"
                      unit="%"
                      ariaLabel={copy.hud.tempAria}
                    />
                    <span className="sc-gauge-title">{copy.hud.tempLabel} {hud.temp.toFixed(1)}°C</span>
                  </div>
                </div>
              </div>
            </BorderGlow>

            <div className="sc-story-box">
              <div>
                <div style={{ fontSize: 12, color: 'var(--sc-muted)', fontFamily: 'var(--sc-font-mono)', marginBottom: 12 }}>{copy.hud.runtimeEyebrow}</div>
                <div className="sc-prose-entry" dangerouslySetInnerHTML={{ __html: hud.html }} />
              </div>

              <div className="sc-choice-list">
                {hud.menu.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="sc-choice-btn"
                    disabled={Boolean(item.locked)}
                    onClick={() => engine.choose(item.id)}
                  >
                    <span>{item.label}</span>
                    <span style={{ fontSize: 12, color: item.locked ? 'var(--sc-danger)' : 'var(--sc-muted)' }}>
                      {item.locked ? item.locked.join(' · ') : item.costs.join(' · ')}
                    </span>
                  </button>
                ))}
              </div>

              <div className="sc-undo-bar">
                <button type="button" className="sc-pill" disabled={!hud.canBack} onClick={() => engine.back()}>
                  {copy.hud.undoBtn}
                </button>
                <button type="button" className="sc-pill" disabled={!hud.canForward} onClick={() => engine.forward()}>
                  {copy.hud.forwardBtn}
                </button>
                <button type="button" className="sc-pill" onClick={() => engine.start(1)}>
                  {copy.hud.resetBtn}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 6 UI Presets */}
        <section id="presets" className="sc-section">
          <div className="sc-section-head">
            <div>
              <h2>{copy.presets.title}</h2>
              <p>{copy.presets.desc}</p>
            </div>
          </div>
          <div className="sc-preset-grid">
            {copy.presets.cards.map((card) => (
              <GlareHover
                key={card.id}
                width="100%"
                background="#111318"
                borderColor="rgba(255,255,255,0.09)"
                borderRadius="14px"
                glareColor="#e8a85c"
                glareOpacity={0.18}
              >
                <div className="sc-preset-card" role="button" tabIndex={0} onClick={() => jumpPreset(card.id)} onKeyDown={(e) => e.key === 'Enter' && jumpPreset(card.id)}>
                  <span className="sc-preset-tag">{card.tag}</span>
                  <h3 className="sc-preset-title">{card.name}</h3>
                  <p className="sc-preset-desc">{card.desc}</p>
                </div>
              </GlareHover>
            ))}
          </div>
        </section>

        {/* Why Kitan over SugarCube 2 */}
        <section id="compare" className="sc-section">
          <div className="sc-section-head">
            <div>
              <h2>{copy.compare.title}</h2>
              <p>{copy.compare.desc}</p>
            </div>
          </div>
          <div className="sc-spot-grid">
            {copy.compare.highlights.map((item) => (
              <SpotlightCard key={item.title} className="sc-spot-card" spotlightColor="#e8a85c" intensity={0.14}>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </SpotlightCard>
            ))}
          </div>
        </section>

        <footer className="sc-footer">
          <span>{copy.footer.left}</span>
          <span>
            {copy.footer.right} ·{' '}
            <a href={REPO_URL} target="_blank" rel="noreferrer" style={{ color: 'var(--sc-amber)' }}>
              {copy.footer.githubLabel}
            </a>
          </span>
        </footer>
      </div>
    </ClickSpark>
  );
}
