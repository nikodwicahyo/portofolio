import { Fragment, useState, useEffect, useRef } from 'react';
import { Code2, Github, Globe, User } from 'lucide-react';

// Splash timeline (ms from first paint). Entrance and typing are CSS
// animations (index.css: splashIn / splashType), so they start at paint
// with no JS gate; JS only fires the exit and the skip. Keep
// SPLASH_EXIT_MS in sync with the .splash-out duration in index.css
// (scripts/welcomeSplash.test.mjs guards it). Purpose of the sequence:
// icons slide in, each word follows, the handle types out, then a beat
// where the whole message is readable before the exit. Total 3000ms.
const ICON_STEP_MS = 100;
const WORD_BASE_MS = 200;
const WORD_STEP_MS = 110;
const PILL_DELAY_MS = 950;
const TYPE_DELAY_MS = 1300;
const TYPE_STEP_MS = 75;
const SPLASH_HOLD_MS = 2500;
const SPLASH_EXIT_MS = 500;
const HANDLE = "nikodwchy";
const WORDS_LINE_1 = ["Welcome", "To", "My"];
const WORDS_LINE_2 = ["Portfolio", "Website"];

const IconButton = ({ Icon }) => (
  <div className="p-2 sm:p-3 bg-soft border border-edge rounded-full transition-colors duration-300 hover:border-edge-strong hover:bg-soft-strong">
    <Icon className="w-5 h-5 sm:w-6 sm:h-6 md:w-8 md:h-8 text-primary" />
  </div>
);

const Word = ({ word, delay }) => (
  <span
    className="splash-in splash-from-left inline-block px-2 text-primary"
    style={{ animationDelay: `${delay}ms` }}
  >
    {word}
  </span>
);

const WordLine = ({ words, firstIndex, className }) => (
  <span className={className}>
    {words.map((word, index) => (
      <Fragment key={word}>
        {index > 0 && ' '}
        <Word word={word} delay={WORD_BASE_MS + (firstIndex + index) * WORD_STEP_MS} />
      </Fragment>
    ))}
  </span>
);

const WelcomeScreen = ({ onLoadingComplete, onExitStart }) => {
  const [exiting, setExiting] = useState(false);
  const doneRef = useRef(null);

  useEffect(() => {
    // The splash is deliberately NOT skipped for OS reduced-motion
    // settings: Chrome on Windows reports reduce when the Windows
    // animation-effects toggle is off, which turned this splash into a
    // sub-100ms flash (owner choice in docs/PERF.md). Instead, the first
    // click, tap, or keypress goes straight to the exit.
    let started = false;
    const beginExit = () => {
      if (started) return;
      started = true;
      window.removeEventListener('pointerdown', beginExit, true);
      window.removeEventListener('keydown', beginExit, true);
      // Fire before the exit animation so the page underneath can start its
      // entrance in sync with the splash fading out (no gap/fade-up after).
      onExitStart?.();
      setExiting(true);
      doneRef.current = setTimeout(() => {
        onLoadingComplete?.();
      }, SPLASH_EXIT_MS);
    };
    const timer = setTimeout(beginExit, SPLASH_HOLD_MS);
    window.addEventListener('pointerdown', beginExit, true);
    window.addEventListener('keydown', beginExit, true);

    return () => {
      clearTimeout(timer);
      if (doneRef.current) clearTimeout(doneRef.current);
      window.removeEventListener('pointerdown', beginExit, true);
      window.removeEventListener('keydown', beginExit, true);
    };
  }, [onLoadingComplete, onExitStart]);

  // The exit (fade + gentle scale, children drifting up) is a CSS keyframe:
  // framer-motion used to cost 40 KB gzipped and ~125 ms of boot CPU for it.
  return (
    <div
      // z-100 clears the z-50 navbar. No fade-in: the page underneath must never
      // show through, only the exit animates.
      className={`fixed inset-0 z-[100] bg-bg${exiting ? ' splash-out' : ''}`}
      inert=""
      aria-hidden="true"
    >
      <div className="relative min-h-dvh flex items-center justify-center px-4">
        <div className="w-full max-w-4xl mx-auto">
          {/* Icons */}
          <div className="splash-child flex justify-center gap-3 sm:gap-4 md:gap-8 mb-6 sm:mb-8 md:mb-12">
            {[Code2, User, Github].map((Icon, index) => (
              <div
                key={index}
                className="splash-in splash-from-top"
                style={{ animationDelay: `${index * ICON_STEP_MS}ms` }}
              >
                <IconButton Icon={Icon} />
              </div>
            ))}
          </div>

          {/* Welcome Text */}
          <div className="splash-child text-center mb-6 sm:mb-8 md:mb-12">
            <h1 className="text-3xl sm:text-4xl md:text-6xl font-bold text-primary">
              <WordLine words={WORDS_LINE_1} firstIndex={0} className="block mb-2 sm:mb-4" />
              <WordLine words={WORDS_LINE_2} firstIndex={3} className="block" />
            </h1>
          </div>

          {/* Handle pill: decorative inside the inert splash, so a span, not
              a link. Chars reserve their width from the first frame
              (opacity 0 until typed), so the pill never resizes. */}
          <div className="splash-child text-center">
            <span
              className="splash-in inline-flex items-center gap-2 px-4 py-2 sm:px-6 sm:py-3 rounded-full border border-edge bg-soft"
              style={{ animationDelay: `${PILL_DELAY_MS}ms` }}
            >
              <Globe className="w-4 h-4 sm:w-5 sm:h-5 text-secondary" />
              <span className="text-primary text-lg sm:text-xl md:text-2xl">
                {HANDLE.split('').map((ch, index) => (
                  <span
                    key={index}
                    className="splash-char"
                    style={{ animationDelay: `${TYPE_DELAY_MS + index * TYPE_STEP_MS}ms` }}
                  >
                    {ch}
                  </span>
                ))}
                <span
                  className="splash-cursor"
                  style={{ animationDelay: `${PILL_DELAY_MS}ms` }}
                >
                  |
                </span>
              </span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default WelcomeScreen;
