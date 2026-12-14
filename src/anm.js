/* Annnimate components (annnimate.com): Text Reveal, Element Reveal, Parallax,
   Process Rail, Rectangle Text Reveal, Magnetic Button. Each runs in its own
   scope. Local changes are marked "DM:". */

/* ---------- Text Reveal ---------- */
(function () {
  'use strict';
  if (typeof gsap === 'undefined') return;
  gsap.registerPlugin(ScrollTrigger, SplitText);

  function initScrollTextReveal() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const elements = document.querySelectorAll("[data-anm-scroll-text-reveal]");
    if (!elements.length) return;

    const textSplitConfig = {
      lines: { duration: 0.8, stagger: 0.08 },
      words: { duration: 0.6, stagger: 0.06 },
      chars: { duration: 0.4, stagger: 0.01 },
    };
    const defaults = { type: "lines", start: "top 80%", end: null, scrub: false, ease: "expo.out", yPercent: 110, markers: false };

    const getConfig = (el) => {
      const type = el.dataset.anmType || defaults.type;
      const config = textSplitConfig[type] || textSplitConfig.lines;
      const hasDuration = el.hasAttribute("data-anm-duration");
      const hasStagger = el.hasAttribute("data-anm-stagger");
      const hasYPercent = el.hasAttribute("data-anm-y-percent");
      return {
        type: type,
        start: el.dataset.anmStart || defaults.start,
        end: el.dataset.anmEnd || defaults.end,
        scrub: el.dataset.anmScrub === "true" || parseFloat(el.dataset.anmScrub) || defaults.scrub,
        duration: hasDuration ? parseFloat(el.dataset.anmDuration) : config.duration,
        ease: el.dataset.anmEase || defaults.ease,
        stagger: hasStagger ? parseFloat(el.dataset.anmStagger) : config.stagger,
        yPercent: hasYPercent ? parseFloat(el.dataset.anmYPercent) : defaults.yPercent,
        markers: el.dataset.anmMarkers === "true" || defaults.markers,
      };
    };

    const isDisabled = (el) => {
      const disable = el.dataset.anmDisable;
      if (!disable) return false;
      const breakpoints = {
        mobile: "(max-width: 479px)", tablet: "(max-width: 991px)",
        landscape: "(orientation: landscape) and (max-width: 767px)", desktop: "(min-width: 992px)",
      };
      return disable.split(",").some((v) => breakpoints[v.trim()] && window.matchMedia(breakpoints[v.trim()]).matches);
    };

    document.fonts.ready.then(() => {
      elements.forEach((element) => {
        if (isDisabled(element)) { gsap.set(element, { autoAlpha: 1 }); return; }
        const config = getConfig(element);
        const targetSelector = element.dataset.anmTarget;
        let textTargets = targetSelector ? Array.from(element.querySelectorAll(targetSelector)) : [element];
        if (!textTargets.length) textTargets = [element];
        textTargets.forEach((textElement) => animateTextElement(textElement, element, config));
      });
    });

    function animateTextElement(textElement, triggerElement, config) {
      const typesToSplit = config.type === "lines" ? ["lines"] : config.type === "words" ? ["lines", "words"] : ["lines", "words", "chars"];
      SplitText.create(textElement, {
        type: typesToSplit.join(","),
        mask: "lines",
        autoSplit: true,
        linesClass: "split-line",
        wordsClass: "split-word",
        charsClass: "split-char",
        onSplit: function (instance) {
          const targets = instance[config.type];
          gsap.set(targets, { yPercent: config.yPercent, force3D: true });
          gsap.set(textElement, { autoAlpha: 1 });
          // DM: a clamped start sits at 0 for text that is already on screen at load,
          // so it would wait for the first scroll. Play first-screen text straight away.
          const firstScreen = triggerElement.getBoundingClientRect().top + window.scrollY < window.innerHeight * 0.98;
          if (firstScreen) {
            return gsap.to(targets, { yPercent: 0, duration: config.duration, stagger: config.stagger, ease: config.ease, force3D: true, delay: 0.2 });
          }
          return gsap.to(targets, {
            yPercent: 0,
            duration: config.duration,
            stagger: config.stagger,
            ease: config.ease,
            force3D: true,
            scrollTrigger: {
              trigger: triggerElement,
              start: () => `clamp(${config.start})`,
              end: () => config.end,
              scrub: config.scrub,
              once: true,
              invalidateOnRefresh: true,
              markers: config.markers,
            },
          });
        },
      });
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initScrollTextReveal);
  else initScrollTextReveal();
})();

/* ---------- Element Reveal ---------- */
(function () {
  'use strict';
  if (typeof gsap === 'undefined') return;
  gsap.registerPlugin(ScrollTrigger);

  function initScrollReveal() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const sections = document.querySelectorAll('[data-anm-scroll-reveal]');
    if (!sections.length) return;

    const defaults = { start: 'top 80%', end: null, scrub: false, duration: 0.8, ease: 'expo.out', distance: 50, scale: 0.9, stagger: 0, rotate: 10, blur: 10 };

    const getConfig = (el) => {
      const type = el.dataset.anmType || el.dataset.anmScrollReveal || 'fade';
      const has = (a) => el.hasAttribute(a);
      return {
        type: type,
        start: el.dataset.anmStart || defaults.start,
        end: el.dataset.anmEnd || defaults.end,
        scrub: el.dataset.anmScrub === 'true' || parseFloat(el.dataset.anmScrub) || defaults.scrub,
        duration: has('data-anm-duration') ? parseFloat(el.dataset.anmDuration) : defaults.duration,
        ease: el.dataset.anmEase || defaults.ease,
        distance: has('data-anm-distance') ? parseFloat(el.dataset.anmDistance) : defaults.distance,
        scale: has('data-anm-scale') ? parseFloat(el.dataset.anmScale) : defaults.scale,
        stagger: has('data-anm-stagger') ? parseFloat(el.dataset.anmStagger) : defaults.stagger,
        rotate: has('data-anm-rotate') ? parseFloat(el.dataset.anmRotate) : defaults.rotate,
        blur: has('data-anm-blur') ? parseFloat(el.dataset.anmBlur) : defaults.blur,
      };
    };

    const isDisabled = (el) => {
      const disable = el.dataset.anmDisable;
      if (!disable) return false;
      const breakpoints = {
        mobile: '(max-width: 479px)', tablet: '(max-width: 991px)', desktop: '(min-width: 992px)',
        landscape: '(orientation: landscape) and (max-width: 767px)',
      };
      return disable.split(',').some(v => breakpoints[v.trim()] && window.matchMedia(breakpoints[v.trim()]).matches);
    };

    const getAnimationProps = (type, config) => {
      const from = { opacity: 0 };
      const to = { opacity: 1, force3D: true };
      switch (type) {
        case 'fade': break;
        case 'slide': case 'slide-up': from.y = () => config.distance; to.y = 0; break;
        case 'slide-down': from.y = () => -config.distance; to.y = 0; break;
        case 'slide-left': from.x = () => config.distance; to.x = 0; break;
        case 'slide-right': from.x = () => -config.distance; to.x = 0; break;
        case 'scale': from.scale = () => config.scale; to.scale = 1; break;
        case 'clip':
          from.clipPath = 'polygon(0% 0%, 100% 0%, 100% 0%, 0% 0%)';
          to.clipPath = 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)';
          break;
        case 'clip-center':
          from.clipPath = 'polygon(50% 50%, 50% 50%, 50% 50%, 50% 50%)';
          to.clipPath = 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)';
          break;
        case 'blur': from.filter = () => `blur(${config.blur}px)`; to.filter = 'blur(0px)'; break;
        case 'rotate': from.rotation = () => config.rotate; to.rotation = 0; break;
        default: break;
      }
      return { from, to };
    };

    sections.forEach(section => {
      const targetSelector = section.dataset.anmTarget;
      let targets;
      if (targetSelector) {
        const selected = section.querySelectorAll(targetSelector);
        targets = selected.length > 0 ? Array.from(selected) : [section];
      } else {
        const children = section.querySelectorAll(':scope > *');
        targets = children.length > 0 ? Array.from(children) : [section];
      }
      // DM: a disabled viewport shows the content instead of leaving it hidden
      if (isDisabled(section)) { gsap.set(targets, { opacity: 1 }); return; }

      const config = getConfig(section);
      const { from, to } = getAnimationProps(config.type, config);
      // DM: drop the clip-path once open so focus rings and shadows are not cut off
      if (config.type.indexOf('clip') === 0) to.clearProps = 'clipPath';
      // DM: once a slide/fade has played, drop the leftover transform so text and photos render on the page layer, crisp
      else if (!config.scrub) to.clearProps = 'transform,translate,rotate,scale';
      // DM: blocks already on screen at load play straight away (a clamped start waits for a scroll)
      if (section.getBoundingClientRect().top + window.scrollY < window.innerHeight * 0.98) {
        gsap.fromTo(targets, from, { ...to, duration: config.duration, ease: config.ease, stagger: config.stagger || 0, delay: 0.45 });
        return;
      }
      gsap.fromTo(targets, from, {
        ...to,
        duration: config.scrub ? undefined : config.duration,
        ease: config.scrub ? 'none' : config.ease,
        stagger: config.stagger || 0,
        scrollTrigger: {
          trigger: section,
          start: () => `clamp(${config.start})`,
          end: () => config.end,
          scrub: config.scrub,
          once: true,
          invalidateOnRefresh: true,
        },
      });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initScrollReveal);
  else initScrollReveal();
})();

/* ---------- Parallax ---------- */
(function () {
  'use strict';
  if (typeof gsap === 'undefined') return;
  gsap.registerPlugin(ScrollTrigger);

  function initParallaxScroll() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const elements = document.querySelectorAll("[data-anm-parallax]");
    if (!elements.length) return;

    const defaults = { type: "layered", speed: 0.5, start: "top bottom", end: "bottom top", scrub: 1, direction: "vertical", scale: false, opacity: false, rotation: 0 };

    const getConfig = (el) => {
      const type = el.dataset.anmType || el.dataset.anmParallax || defaults.type;
      return {
        type: type,
        speed: el.hasAttribute("data-anm-speed") ? parseFloat(el.dataset.anmSpeed) : defaults.speed,
        start: el.dataset.anmStart || defaults.start,
        end: el.dataset.anmEnd || defaults.end,
        scrub: el.hasAttribute("data-anm-scrub") ? el.dataset.anmScrub === "true" || parseFloat(el.dataset.anmScrub) : defaults.scrub,
        direction: el.dataset.anmDirection || defaults.direction,
        scale: el.dataset.anmScale === "true",
        opacity: el.dataset.anmOpacity === "true",
        rotation: el.hasAttribute("data-anm-rotation") ? parseFloat(el.dataset.anmRotation) : defaults.rotation,
      };
    };

    const isDisabled = (el) => {
      const disable = el.dataset.anmDisable;
      if (!disable) return false;
      const breakpoints = {
        mobile: "(max-width: 479px)", tablet: "(max-width: 991px)",
        landscape: "(orientation: landscape) and (max-width: 767px)", desktop: "(min-width: 992px)",
      };
      return disable.split(",").some((v) => breakpoints[v.trim()] && window.matchMedia(breakpoints[v.trim()]).matches);
    };

    const getAnimationProps = (type, config) => {
      const distance = () => 100 * config.speed;
      const animProps = { ease: "none", force3D: true };
      if (config.direction === "horizontal") animProps.x = distance; else animProps.y = distance;
      if (config.scale) animProps.scale = () => 1 + config.speed * 0.2;
      if (config.opacity) animProps.opacity = () => Math.max(0.3, 1 - config.speed * 0.5);
      return animProps;
    };

    elements.forEach((element) => {
      if (isDisabled(element)) return;
      const config = getConfig(element);
      const animProps = getAnimationProps(config.type, config);
      // DM: the trigger can be an ancestor (the hero), so the image moves with its frame
      const trigger = element.dataset.anmTrigger ? element.closest(element.dataset.anmTrigger) || element : element;
      gsap.to(element, {
        ...animProps,
        scrollTrigger: {
          trigger: trigger,
          start: () => config.start,
          end: () => config.end,
          scrub: config.scrub,
          invalidateOnRefresh: true,
        },
      });
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initParallaxScroll);
  else initParallaxScroll();
})();

/* ---------- Rectangle Text Reveal ---------- */
(function () {
  'use strict';
  if (typeof gsap === 'undefined') return;
  gsap.registerPlugin(ScrollTrigger, SplitText);

  function initRectangleTextReveal() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const elements = document.querySelectorAll("[data-anm-rectangle-reveal]");
    if (!elements.length) return;

    const defaults = { start: "top 95%", scrub: false, stagger: 0.05, duration: 0.8, direction: "left", rectangleEase: "expo.inOut", textEase: "expo.out", rectangleColor: "#e8e8e8" };

    const getConfig = (el) => {
      let scrub = defaults.scrub;
      if (el.hasAttribute("data-anm-scrub")) {
        const v = el.dataset.anmScrub;
        scrub = v === "true" ? true : parseFloat(v) || true;
      }
      return {
        start: el.dataset.anmStart || defaults.start,
        end: el.dataset.anmEnd || "top 50%",
        scrub: scrub,
        stagger: el.hasAttribute("data-anm-stagger") ? parseFloat(el.dataset.anmStagger) : defaults.stagger,
        duration: el.hasAttribute("data-anm-duration") ? parseFloat(el.dataset.anmDuration) : defaults.duration,
        direction: el.dataset.anmDirection || defaults.direction,
        rectangleEase: el.dataset.anmRectangleEase || defaults.rectangleEase,
        textEase: el.dataset.anmTextEase || defaults.textEase,
        rectangleColor: el.dataset.anmRectangleColor || defaults.rectangleColor,
      };
    };

    document.fonts.ready.then(() => {
      elements.forEach((element) => {
        const config = getConfig(element);
        const targetSelector = element.dataset.anmTarget;
        let textTargets = targetSelector ? Array.from(element.querySelectorAll(targetSelector)) : [element];
        if (!textTargets.length) textTargets = [element];
        textTargets.forEach((t) => animateTextElement(t, element, config));
      });
    });

    function animateTextElement(textElement, triggerElement, config) {
      gsap.set(textElement, { autoAlpha: 1 });
      const isLeft = config.direction === "left";
      const transformOrigin = isLeft ? "left center" : "right center";
      const textOffset = isLeft ? 80 : -80;

      const split = new SplitText(textElement, { type: "lines", linesClass: "rectangle_text_reveal_line" });
      const lines = split.lines;

      lines.forEach((line) => {
        const wrapper = document.createElement("div");
        wrapper.className = "rectangle_text_reveal_line_wrapper";
        wrapper.style.position = "relative";
        wrapper.style.overflow = "hidden";
        wrapper.style.display = "inline-block";
        wrapper.style.width = "fit-content";
        line.parentNode.insertBefore(wrapper, line);
        wrapper.appendChild(line);

        const rectangle = document.createElement("div");
        rectangle.className = "rectangle_text_reveal_overlay";
        rectangle.style.position = "absolute";
        rectangle.style.top = "0";
        rectangle.style.left = "0";
        rectangle.style.width = "100%";
        rectangle.style.height = "100%";
        rectangle.style.backgroundColor = config.rectangleColor;
        rectangle.style.borderRadius = "4px";
        rectangle.style.transformOrigin = transformOrigin;
        rectangle.style.zIndex = "1";
        wrapper.appendChild(rectangle);

        gsap.set(line, { x: textOffset, autoAlpha: 0, force3D: true, position: "relative", zIndex: "0" });
      });

      const rectangles = textElement.querySelectorAll(".rectangle_text_reveal_overlay");
      const lineElements = textElement.querySelectorAll(".rectangle_text_reveal_line");

      const st = { trigger: triggerElement, start: () => config.start, invalidateOnRefresh: true };
      if (config.scrub) { st.end = () => config.end; st.scrub = config.scrub; }
      else st.toggleActions = "play none none none";

      const tl = gsap.timeline({ scrollTrigger: st });
      const animDuration = config.scrub ? 1 : config.duration;
      gsap.set(rectangles, { force3D: true, willChange: "transform" });
      tl.to(rectangles, { scaleX: 0, duration: animDuration, ease: config.rectangleEase, stagger: config.stagger, force3D: true });
      tl.to(lineElements, {
        x: 0, autoAlpha: 1, duration: animDuration, ease: config.textEase, stagger: config.stagger, force3D: true,
        onComplete: () => {
          gsap.set(rectangles, { clearProps: "willChange" });
          gsap.set(lineElements, { clearProps: "willChange" });
        },
      }, "<+60%");
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initRectangleTextReveal);
  else initRectangleTextReveal();
})();

/* ---------- Magnetic Button ---------- */
(function () {
  "use strict";
  if (typeof gsap === 'undefined') return;

  const ANIMATION_SELECTOR = "[data-anm-magnetic-button]";
  const DEFAULTS = { strength: 25, textStrength: 35, textMagnet: true, duration: 1.0, ease: "power4.out", releaseEase: "elastic.out(1, 0.3)", releaseDuration: 1.6 };
  const animatedElements = new WeakMap();

  function initAnimation() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (window.matchMedia("(pointer: coarse)").matches) return;
    document.querySelectorAll(ANIMATION_SELECTOR).forEach(setupAnimation);
  }

  function setupAnimation(element) {
    if (animatedElements.has(element)) return;
    const config = {
      strength: parseFloat(element.dataset.anmStrength) || DEFAULTS.strength,
      textStrength: parseFloat(element.dataset.anmTextStrength) || DEFAULTS.textStrength,
      textMagnet: element.dataset.anmTextMagnet !== undefined ? element.dataset.anmTextMagnet !== "false" : DEFAULTS.textMagnet,
      duration: parseFloat(element.dataset.anmDuration) || DEFAULTS.duration,
      ease: element.dataset.anmEase || DEFAULTS.ease,
      releaseEase: element.dataset.anmReleaseEase || DEFAULTS.releaseEase,
      releaseDuration: parseFloat(element.dataset.anmReleaseDuration) || DEFAULTS.releaseDuration,
    };
    const textElement = config.textMagnet ? element.querySelector("[data-anm-magnetic-text]") : null;

    function resetElement(el) {
      if (!el) return;
      gsap.killTweensOf(el);
      gsap.set(el, { x: 0, y: 0, rotate: "0.001deg", clearProps: "all" });
    }
    function handleMouseEnter() { resetElement(element); resetElement(textElement); }
    function handleMouseMove(e) {
      const rect = element.getBoundingClientRect();
      const ox = ((e.clientX - rect.left) / element.offsetWidth - 0.5) * (config.strength / 16);
      const oy = ((e.clientY - rect.top) / element.offsetHeight - 0.5) * (config.strength / 16);
      gsap.to(element, { x: ox + "em", y: oy + "em", rotate: "0.001deg", ease: config.ease, duration: config.duration });
      if (textElement) {
        const tx = ((e.clientX - rect.left) / element.offsetWidth - 0.5) * (config.textStrength / 16);
        const ty = ((e.clientY - rect.top) / element.offsetHeight - 0.5) * (config.textStrength / 16);
        gsap.to(textElement, { x: tx + "em", y: ty + "em", rotate: "0.001deg", ease: config.ease, duration: config.duration * 1.25 });
      }
    }
    function handleMouseLeave() {
      gsap.to(element, { x: 0, y: 0, ease: config.releaseEase, duration: config.releaseDuration, clearProps: "all" });
      if (textElement) gsap.to(textElement, { x: 0, y: 0, ease: config.releaseEase, duration: config.releaseDuration * 1.25, clearProps: "all" });
    }
    element.addEventListener("mouseenter", handleMouseEnter);
    element.addEventListener("mousemove", handleMouseMove);
    element.addEventListener("mouseleave", handleMouseLeave);
    animatedElements.set(element, true);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initAnimation);
  else initAnimation();
})();

/* ---------- Process Rail ---------- */
(function () {
  'use strict';
  if (typeof gsap === 'undefined' || typeof MotionPathPlugin === 'undefined' || typeof DrawSVGPlugin === 'undefined' || typeof CustomEase === 'undefined') return;
  gsap.registerPlugin(ScrollTrigger, MotionPathPlugin, DrawSVGPlugin, CustomEase);

  function initProcessRail(container) {
    const rail = container.querySelector('[data-anm-prl-rail]');
    const bead = container.querySelector('[data-anm-prl-bead]');
    const paths = Array.from(container.querySelectorAll('[data-anm-prl-path]'));
    const stepEls = Array.from(container.querySelectorAll('[data-anm-prl-step]'));
    if (!rail || !bead || !paths.length || !stepEls.length) return;

    const scrubNum = parseFloat(container.dataset.anmScrub);
    const scrub = isNaN(scrubNum) ? 0.6 : (scrubNum > 0 ? scrubNum : true);
    const beadSize = parseFloat(container.dataset.anmBeadSize || '10');
    const sticky = container.dataset.anmSticky !== 'false';
    const stagger = parseFloat(container.dataset.anmStagger || '0.08');

    CustomEase.create('annnimate', 'M0,0 C0.3,0.9 0.1,1 1,1');
    const EASE = 'annnimate';
    const TRACK_VH = 200;
    const ARRIVE = 0.02;
    const CARD_DUR = 0.5;
    const MEDIA_DUR = 0.8;
    const ROLL_DUR = 0.6;
    const ROLL_STAGGER = 0.05;
    const UPCOMING = 0.42;
    const VISITED = 0.72;
    const MEDIA_FROM = 0.9;
    const MOBILE_READ = '60%';

    let tl = null, current = null, active = -1, reduced = false, resizeTimer = null;
    const steps = [];
    const ghosts = new Map();
    const mm = gsap.matchMedia();

    function anchorAt(i) { return current && current.anchors ? current.anchors[i] : 0; }
    function pathFor(isMobile) {
      const want = isMobile ? 'mobile' : 'desktop';
      return paths.find(function (p) { return p.dataset.anmPrlPath === want; }) || paths[0];
    }

    function buildColumns(host) {
      const text = host.textContent.trim();
      const strips = [], hidden = [], targets = [];
      host.textContent = '';
      text.split('').forEach(function (ch) {
        if (!/[0-9]/.test(ch)) {
          const plain = document.createElement('span');
          plain.textContent = ch;
          host.appendChild(plain);
          return;
        }
        const d = parseInt(ch, 10);
        const len = d + 1;
        const col = document.createElement('span');
        col.className = 'prl_col';
        const strip = document.createElement('span');
        strip.className = 'prl_strip';
        for (let g = 0; g <= d; g++) {
          const glyph = document.createElement('span');
          glyph.className = 'prl_glyph';
          glyph.textContent = String(g);
          strip.appendChild(glyph);
        }
        col.appendChild(strip);
        host.appendChild(col);
        strips.push(strip);
        hidden.push(100 / len);
        targets.push(-d * 100 / len);
      });
      return { strips: strips, hidden: hidden, targets: targets };
    }

    function ghostOf(path) {
      const ghost = path.cloneNode(false);
      ghost.removeAttribute('data-anm-prl-path');
      ghost.setAttribute('class', 'prl_path_ghost');
      path.parentNode.insertBefore(ghost, path);
      ghosts.set(path, ghost);
    }

    function layout() {
      if (!current) return;
      const path = current.path;
      const svg = path.ownerSVGElement;
      const rr = rail.getBoundingClientRect();
      const sr = svg.getBoundingClientRect();
      const w = Math.max(1, Math.round(sr.width));
      const h = Math.max(1, Math.round(sr.height));
      const n = steps.length;
      let d;
      if (current.isMobile) {
        const ys = steps.map(function (s) {
          const r = (s.num || s.el).getBoundingClientRect();
          return Math.round(r.top - sr.top + r.height / 2);
        });
        d = 'M ' + w / 2 + ' ' + ys[0] + ' L ' + w / 2 + ' ' + ys[n - 1];
        current.anchors = steps.map(function (s, i) { return n > 1 ? i / (n - 1) : 0.5; });
      } else {
        d = 'M 0 ' + h / 2 + ' L ' + w + ' ' + h / 2;
        current.anchors = steps.map(function (s) {
          const r = s.el.getBoundingClientRect();
          return gsap.utils.clamp(0, 1, (r.left + r.width / 2 - sr.left) / w);
        });
      }
      svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
      if (path.getAttribute('d') !== d) {
        path.setAttribute('d', d);
        const ghost = ghosts.get(path);
        if (ghost) ghost.setAttribute('d', d);
      }
      const raw = MotionPathPlugin.getRawPath(path);
      MotionPathPlugin.cacheRawPathMeasurements(raw);
      const toRail = function (pt) { return { x: sr.left - rr.left + pt.x, y: sr.top - rr.top + pt.y }; };
      current.pts = steps.map(function (s, i) { return toRail(MotionPathPlugin.getPositionOnPath(raw, anchorAt(i))); });
      current.start = toRail(MotionPathPlugin.getPositionOnPath(raw, 0));
      current.end = toRail(MotionPathPlugin.getPositionOnPath(raw, 1));
    }

    function stepIndexAt(progress) {
      if (!tl || progress <= 0) return -1;
      const t = progress * tl.duration();
      let idx = -1;
      steps.forEach(function (s, i) { if (t >= anchorAt(i) - 0.0001) idx = i; });
      return idx;
    }

    function setActive(i) {
      if (i === active) return;
      active = i;
      steps.forEach(function (s, k) {
        if (k === i) s.btn.setAttribute('aria-current', 'step');
        else s.btn.removeAttribute('aria-current');
        const reached = k <= i;
        setTier(s, k === i ? 1 : (reached ? VISITED : UPCOMING));
        s.el.classList.toggle('is-reached', reached);
        s.el.classList.toggle('is-active', k === i);
        showMedia(s, reached);
        rollNumber(s, reached);
      });
    }

    function clearActive() {
      active = -1;
      steps.forEach(function (s) {
        s.btn.removeAttribute('aria-current');
        s.el.classList.remove('is-reached', 'is-active');
        gsap.killTweensOf([s.media].concat(s.fade, s.strips).filter(Boolean));
      });
    }

    function setTier(s, opacity) {
      if (s.tier === opacity) return;
      s.tier = opacity;
      if (reduced) { gsap.set(s.fade, { opacity: opacity }); return; }
      gsap.to(s.fade, { opacity: opacity, duration: CARD_DUR, ease: EASE, overwrite: true });
    }

    function showMedia(s, reached) {
      if (!s.media || s.shown === reached) return;
      s.shown = reached;
      const to = reached ? { opacity: 1, scale: 1 } : { opacity: 0, scale: MEDIA_FROM };
      if (reduced) { gsap.set(s.media, to); return; }
      gsap.to(s.media, Object.assign(to, { duration: reached ? MEDIA_DUR : MEDIA_DUR * 0.6, delay: reached ? stagger : 0, ease: EASE, overwrite: true, force3D: true }));
    }

    function rollNumber(s, reached) {
      if (!s.strips.length || s.rolled === reached) return;
      s.rolled = reached;
      const to = function (k) { return reached ? s.targets[k] : s.hidden[k]; };
      if (reduced) { s.strips.forEach(function (strip, k) { gsap.set(strip, { yPercent: to(k) }); }); return; }
      gsap.to(s.strips, {
        yPercent: function (k) { return to(k); },
        duration: ROLL_DUR, delay: reached ? stagger * 2 : 0, ease: EASE,
        stagger: reached ? ROLL_STAGGER : -ROLL_STAGGER, overwrite: true, force3D: true,
      });
    }

    function scrollToStep(i) {
      if (!tl || !tl.scrollTrigger || i < 0 || i >= steps.length) return;
      const st = tl.scrollTrigger;
      const t = Math.min(tl.duration(), anchorAt(i) + ARRIVE);
      const top = st.start + (st.end - st.start) * (t / tl.duration());
      window.scrollTo({ top: top, behavior: reduced ? 'auto' : 'smooth' });
    }

    function makeTrigger() {
      const base = {
        scrub: scrub,
        invalidateOnRefresh: true,
        onRefreshInit: layout,
        onUpdate: function (self) { setActive(stepIndexAt(self.progress)); },
      };
      if (current.isMobile) {
        return Object.assign(base, {
          trigger: rail,
          start: function () { return 'clamp(top+=' + Math.round(current.pts[0].y) + ' ' + MOBILE_READ + ')'; },
          end: function () { return 'clamp(top+=' + Math.round(current.pts[current.pts.length - 1].y) + ' ' + MOBILE_READ + ')'; },
        });
      }
      if (sticky) return Object.assign(base, { trigger: container, start: 'top top', end: 'bottom bottom' });
      // DM: without the sticky stage, run the bead while the rail itself crosses the
      // middle of the screen, so every step lights up while it is still in view
      return Object.assign(base, { trigger: rail, start: 'top 82%', end: 'bottom 40%' }); // DM: longer run, calmer steps
    }

    function parkRest() {
      steps.forEach(function (s) {
        gsap.killTweensOf([s.media].concat(s.fade, s.strips).filter(Boolean));
        gsap.set(s.fade, { opacity: UPCOMING });
        if (s.media) gsap.set(s.media, { opacity: 0, scale: MEDIA_FROM, force3D: true });
        s.strips.forEach(function (strip, k) { gsap.set(strip, { yPercent: s.hidden[k] }); });
        s.tier = UPCOMING; s.shown = false; s.rolled = false;
      });
    }

    function buildTimeline() {
      const path = current.path;
      const t = gsap.timeline({ defaults: { ease: EASE, force3D: true }, scrollTrigger: makeTrigger() });
      t.to(bead, {
        motionPath: { path: path, align: path, alignOrigin: [0.5, 0.5], autoRotate: false, start: 0, end: 1 },
        ease: 'none', duration: 1, immediateRender: true,
      }, 0);
      t.fromTo(path, { drawSVG: '0% 0%' }, { drawSVG: '0% 100%', ease: 'none', force3D: false, duration: 1 }, 0);
      steps.forEach(function (s, i) { t.addLabel('step' + (i + 1), anchorAt(i)); });
      return t;
    }

    function buildReduced() {
      const t = gsap.timeline({ scrollTrigger: makeTrigger() });
      steps.forEach(function (s, i) {
        const at = anchorAt(i);
        const when = i === 0 ? 0 : at;
        t.set(current.path, { drawSVG: '0% ' + at * 100 + '%' }, when);
        t.set(bead, { x: function () { return current.pts[i].x; }, y: function () { return current.pts[i].y; }, xPercent: -50, yPercent: -50 }, when);
      });
      return t;
    }

    function onClick(e) {
      const li = e.target.closest('[data-anm-prl-step]');
      if (!li || !container.contains(li)) return;
      scrollToStep(stepEls.indexOf(li));
    }
    function relayout() { layout(); ScrollTrigger.refresh(); }
    function onRefreshed() { if (current) layout(); }
    function onResize() { clearTimeout(resizeTimer); resizeTimer = setTimeout(relayout, 150); }

    // DM: steps open their details on click, so the rail no longer scrolls on click
    container.addEventListener('toggle', relayout, true);
    window.addEventListener('resize', onResize);
    ScrollTrigger.addEventListener('refresh', onRefreshed);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(relayout);

    stepEls.forEach(function (el) {
      const numHost = el.querySelector('[data-anm-prl-num]');
      // DM: numbers sit in circles and stay visible, so they don't roll
      const cols = numHost && !numHost.hasAttribute('data-anm-prl-static') ? buildColumns(numHost) : { strips: [], hidden: [], targets: [] };
      const fade = Array.from(el.querySelectorAll('[data-anm-prl-fade]'));
      steps.push({ el: el, fade: fade.length ? fade : [el], btn: el.querySelector('button') || el, num: numHost, media: el.querySelector('[data-anm-prl-media]'), strips: cols.strips, hidden: cols.hidden, targets: cols.targets });
    });
    paths.forEach(ghostOf);
    container.style.setProperty('--prl-bead', beadSize + 'px');
    container.classList.add('prl_ready');

    mm.add({
      isMobile: '(max-width: 767px)',
      isDesktop: '(min-width: 768px)',
      isReduced: '(prefers-reduced-motion: reduce)',
      isFull: '(prefers-reduced-motion: no-preference)',
    }, function (context) {
      const isMobile = !!context.conditions.isMobile;
      reduced = !!context.conditions.isReduced;
      current = { isMobile: isMobile, path: pathFor(isMobile), pts: [] };
      container.style.setProperty('--prl-track', !isMobile && sticky ? (100 + TRACK_VH) + 'vh' : 'auto');
      layout();
      parkRest();
      tl = reduced ? buildReduced() : buildTimeline();
      return function () {
        if (tl) { if (tl.scrollTrigger) tl.scrollTrigger.kill(true); tl.kill(); tl = null; }
        gsap.set(bead, { clearProps: 'transform' });
        paths.forEach(function (p) { gsap.set(p, { clearProps: 'strokeDasharray,strokeDashoffset' }); });
        clearActive();
        current = null;
      };
    });
  }

  function start() { document.querySelectorAll('[data-anm-process-rail]').forEach(initProcessRail); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();

/* DM: once photos and fonts settle, measure every trigger again */
(function () {
  if (typeof ScrollTrigger === 'undefined') return;
  window.addEventListener('load', function () { ScrollTrigger.refresh(); });
})();
