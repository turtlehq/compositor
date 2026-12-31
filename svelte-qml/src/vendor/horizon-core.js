// generated, do not edit
// Source: horizon-layout/src/lib/core @ 5f1b918f86ab1400b22a356ed4fcf017c202ca87
// Command: node scripts/sync-horizon-core.mjs
var __defProp = Object.defineProperty;
var __defProps = Object.defineProperties;
var __getOwnPropDescs = Object.getOwnPropertyDescriptors;
var __getOwnPropSymbols = Object.getOwnPropertySymbols;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __propIsEnum = Object.prototype.propertyIsEnumerable;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __spreadValues = (a, b) => {
  for (var prop in b || (b = {}))
    if (__hasOwnProp.call(b, prop))
      __defNormalProp(a, prop, b[prop]);
  if (__getOwnPropSymbols)
    for (var prop of __getOwnPropSymbols(b)) {
      if (__propIsEnum.call(b, prop))
        __defNormalProp(a, prop, b[prop]);
    }
  return a;
};
var __spreadProps = (a, b) => __defProps(a, __getOwnPropDescs(b));

// src/lib/core/types.ts
var DEFAULT_MIN_WIDTH_RATIO = 0.1;
var DEFAULT_MIN_HEIGHT_RATIO = 0.2;
function dropTargetType(target) {
  return target.side ? "side" : "tab";
}

// src/lib/core/rectSolver.ts
var DEFAULT_GAP = 6;
var DEFAULT_OUTER_PADDING = 0;
var DEFAULT_MIN_PANE_W = 180;
var DEFAULT_MIN_PANE_H = 120;
var DEFAULT_RESIZER_HIT = 12;
function isSplitNode(node) {
  return "splitPoints" in node;
}
function minSpanForNode(node, isHoriz, opts = {}) {
  const gap = opts.gap !== void 0 ? opts.gap : DEFAULT_GAP;
  const minPaneW = opts.minPaneW !== void 0 ? opts.minPaneW : DEFAULT_MIN_PANE_W;
  const minPaneH = opts.minPaneH !== void 0 ? opts.minPaneH : DEFAULT_MIN_PANE_H;
  if (!isSplitNode(node)) {
    return isHoriz ? minPaneW : minPaneH;
  }
  const sameAxis = node.direction === "horizontal" === isHoriz;
  if (sameAxis) {
    let sum = 0;
    for (let i = 0; i < node.views.length; i++) {
      sum += minSpanForNode(node.views[i], isHoriz, opts);
    }
    return sum + gap * Math.max(0, node.views.length - 1);
  }
  let maxSpan = 0;
  for (let i = 0; i < node.views.length; i++) {
    const childSpan = minSpanForNode(node.views[i], isHoriz, opts);
    if (childSpan > maxSpan) maxSpan = childSpan;
  }
  return maxSpan;
}
function computeLayoutRects(root, viewport, opts = {}) {
  const panes = /* @__PURE__ */ new Map();
  const paneList = [];
  const resizers = [];
  if (!root) {
    return { panes, paneList, resizers };
  }
  const gap = opts.gap !== void 0 ? opts.gap : DEFAULT_GAP;
  const outerPadding = opts.outerPadding !== void 0 ? opts.outerPadding : DEFAULT_OUTER_PADDING;
  const minWidthRatio = opts.minWidthRatio !== void 0 ? opts.minWidthRatio : DEFAULT_MIN_WIDTH_RATIO;
  const minHeightRatio = opts.minHeightRatio !== void 0 ? opts.minHeightRatio : DEFAULT_MIN_HEIGHT_RATIO;
  const resizerHitSize = opts.resizerHitSize !== void 0 ? opts.resizerHitSize : DEFAULT_RESIZER_HIT;
  const hit = Math.max(gap, resizerHitSize);
  const rootBox = {
    x: outerPadding,
    y: outerPadding,
    w: Math.max(0, viewport.width - outerPadding * 2),
    h: Math.max(0, viewport.height - outerPadding * 2)
  };
  const walk = (node, box, path, depth) => {
    if (!isSplitNode(node)) {
      const id = node.id && node.id.length > 0 ? node.id : path;
      const rect = {
        id,
        path,
        config: node,
        depth,
        x: box.x,
        y: box.y,
        w: box.w,
        h: box.h
      };
      paneList.push(rect);
      panes.set(id, rect);
      return;
    }
    const isHoriz = node.direction === "horizontal";
    const n = node.views.length;
    const total = isHoriz ? box.w : box.h;
    const avail = Math.max(0, total - gap * (n - 1));
    for (let i = 0; i < n; i++) {
      const prevSp = i === 0 ? 0 : node.splitPoints[i - 1];
      const nextSp = i === n - 1 ? 1 : node.splitPoints[i];
      const start = prevSp * avail + i * gap;
      const span = Math.max(0, (nextSp - prevSp) * avail);
      const childBox = isHoriz ? { x: box.x + start, y: box.y, w: span, h: box.h } : { x: box.x, y: box.y + start, w: box.w, h: span };
      walk(node.views[i], childBox, `${path}.${i}`, depth + 1);
    }
    const baseRatioFloor = isHoriz ? minWidthRatio : minHeightRatio;
    for (let i = 0; i < n - 1; i++) {
      const ratio = node.splitPoints[i];
      const prevPoint = i === 0 ? 0 : node.splitPoints[i - 1];
      const nextPoint = i === n - 2 ? 1 : node.splitPoints[i + 1];
      const pxFloorL = avail > 0 ? minSpanForNode(node.views[i], isHoriz, opts) / avail : 0;
      const pxFloorR = avail > 0 ? minSpanForNode(node.views[i + 1], isHoriz, opts) / avail : 0;
      let minRatio = prevPoint + Math.max(baseRatioFloor, pxFloorL);
      let maxRatio = nextPoint - Math.max(baseRatioFloor, pxFloorR);
      if (minRatio > maxRatio) {
        const fallbackMin = prevPoint + baseRatioFloor;
        const fallbackMax = nextPoint - baseRatioFloor;
        if (fallbackMin <= fallbackMax) {
          minRatio = fallbackMin;
          maxRatio = fallbackMax;
        } else {
          const mid = (prevPoint + nextPoint) / 2;
          minRatio = mid;
          maxRatio = mid;
        }
      }
      const gutterCenter = ratio * avail + i * gap + gap / 2;
      const rRect = isHoriz ? { x: box.x + gutterCenter - hit / 2, y: box.y, w: hit, h: box.h } : { x: box.x, y: box.y + gutterCenter - hit / 2, w: box.w, h: hit };
      resizers.push({
        id: `rz:${path}:${i}`,
        direction: node.direction,
        split: node,
        index: i,
        splitRect: { x: box.x, y: box.y, w: box.w, h: box.h },
        minRatio,
        maxRatio,
        ratio,
        x: rRect.x,
        y: rRect.y,
        w: rRect.w,
        h: rRect.h
      });
    }
  };
  walk(root, rootBox, "r", 0);
  return { panes, paneList, resizers };
}
function canSplitRect(paneRect, side, opts = {}) {
  const gap = opts.gap !== void 0 ? opts.gap : DEFAULT_GAP;
  const minPaneW = opts.minPaneW !== void 0 ? opts.minPaneW : DEFAULT_MIN_PANE_W;
  const minPaneH = opts.minPaneH !== void 0 ? opts.minPaneH : DEFAULT_MIN_PANE_H;
  if (side === "left" || side === "right") {
    return paneRect.w >= minPaneW * 2 + gap;
  }
  return paneRect.h >= minPaneH * 2 + gap;
}
function contentRectForPane(paneRect, opts = {}) {
  const panePadding = opts.panePadding !== void 0 ? opts.panePadding : DEFAULT_GAP;
  const borderWidth = opts.borderWidth !== void 0 ? opts.borderWidth : 1;
  const tabBarHeight = opts.tabBarHeight !== void 0 ? opts.tabBarHeight : 28;
  const headerGap = opts.headerGap !== void 0 ? opts.headerGap : DEFAULT_GAP;
  const toolbarHeight = opts.toolbarHeight !== void 0 ? opts.toolbarHeight : 0;
  const toolbarSide = opts.toolbarSide !== void 0 ? opts.toolbarSide : "top";
  const contentInsetSide = opts.contentInsetSide !== void 0 ? opts.contentInsetSide : 0;
  const contentInsetBottom = opts.contentInsetBottom !== void 0 ? opts.contentInsetBottom : 0;
  const insetX = borderWidth + panePadding + contentInsetSide;
  const topHeader = tabBarHeight > 0 ? tabBarHeight + headerGap : 0;
  const toolbarInset = toolbarHeight > 0 ? toolbarHeight + headerGap : 0;
  const insetTop = borderWidth + panePadding + topHeader + (toolbarSide === "top" ? toolbarInset : 0);
  const insetBottom = borderWidth + panePadding + contentInsetBottom + (toolbarSide === "bottom" ? toolbarInset : 0);
  return {
    x: paneRect.x + insetX,
    y: paneRect.y + insetTop,
    w: Math.max(0, paneRect.w - insetX * 2),
    h: Math.max(0, paneRect.h - insetTop - insetBottom)
  };
}
function hitTestLayout(panes, point, opts = {}) {
  const panePadding = opts.panePadding !== void 0 ? opts.panePadding : DEFAULT_GAP;
  const borderWidth = opts.borderWidth !== void 0 ? opts.borderWidth : 1;
  const rawTabBar = opts.tabBarHeight !== void 0 ? opts.tabBarHeight : 28;
  const headerGap = opts.headerGap !== void 0 ? opts.headerGap : DEFAULT_GAP;
  const toolbarSide = opts.toolbarSide !== void 0 ? opts.toolbarSide : "top";
  const edgeRatio = opts.edgeRatio !== void 0 ? opts.edgeRatio : 0.25;
  const list = Array.isArray(panes) ? panes : Array.from(panes.values());
  let target = null;
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (point.x >= p.x && point.x <= p.x + p.w && point.y >= p.y && point.y <= p.y + p.h) {
      target = p;
      break;
    }
  }
  if (!target) return null;
  const tabBarHeight = typeof rawTabBar === "function" ? rawTabBar(target) : rawTabBar;
  const tabBottom = target.y + borderWidth + panePadding + tabBarHeight;
  if (tabBarHeight > 0 && point.y <= tabBottom) {
    return { kind: "tabbar", paneId: target.id, pane: target };
  }
  const rawToolbar = opts.toolbarHeight !== void 0 ? opts.toolbarHeight : 0;
  const toolbarHeight = typeof rawToolbar === "function" ? rawToolbar(target) : rawToolbar;
  let bodyTop = tabBarHeight > 0 ? tabBottom + headerGap : target.y + borderWidth + panePadding;
  let bodyBottom = target.y + target.h - borderWidth - panePadding;
  if (toolbarHeight > 0) {
    if (toolbarSide === "top") {
      const toolbarBottom = bodyTop + toolbarHeight;
      if (point.y >= bodyTop && point.y <= toolbarBottom) {
        return { kind: "toolbar", paneId: target.id, pane: target };
      }
      bodyTop = Math.min(bodyBottom, toolbarBottom + headerGap);
    } else {
      const toolbarTop = bodyBottom - toolbarHeight;
      if (point.y >= toolbarTop) {
        return { kind: "toolbar", paneId: target.id, pane: target };
      }
      bodyBottom = Math.max(bodyTop, toolbarTop - headerGap);
    }
  }
  const bodyW = Math.max(1, target.w);
  const bodyH = Math.max(1, bodyBottom - bodyTop);
  const dLeft = (point.x - target.x) / bodyW;
  const dRight = (target.x + target.w - point.x) / bodyW;
  const dTop = (point.y - bodyTop) / bodyH;
  const dBottom = (bodyBottom - point.y) / bodyH;
  let minD = dLeft;
  let side = "left";
  if (dRight < minD) {
    minD = dRight;
    side = "right";
  }
  if (dTop < minD) {
    minD = dTop;
    side = "top";
  }
  if (dBottom < minD) {
    minD = dBottom;
    side = "bottom";
  }
  if (minD < edgeRatio) {
    return { kind: "edge", paneId: target.id, pane: target, side };
  }
  return { kind: "center", paneId: target.id, pane: target };
}

// src/lib/core/motion.ts
var LAYOUT_DURATION_MS = 280;
var TAB_DURATION_MS = 170;
var RETIRE_DURATION_MS = 150;
var TAB_EXIT_DURATION_MS = Math.round(TAB_DURATION_MS * 0.8);
var TAB_FLIP_THRESHOLD_PX = 1;
var GHOST_CLEANUP_GRACE_MS = 80;
var SHAKE_DURATION_MS = 340;
var GHOST_LERP_SPEED = 24;
function resolveEffectiveMotion(preference, systemReducedMotion = false) {
  if (!systemReducedMotion) return preference;
  return preference === "full" ? "reduced" : preference;
}
function programmaticScrollBehavior(motion) {
  return motion === "full" ? "smooth" : "instant";
}
function easeOutExpo(t) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return 1 - Math.pow(2, -10 * t);
}
function cubicBezier(x1, y1, x2, y2) {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sampleX = (u) => ((ax * u + bx) * u + cx) * u;
  const sampleY = (u) => ((ay * u + by) * u + cy) * u;
  const sampleDX = (u) => (3 * ax * u + 2 * bx) * u + cx;
  return (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let u = t;
    for (let i = 0; i < 6; i++) {
      const xErr = sampleX(u) - t;
      if (Math.abs(xErr) < 1e-6) return sampleY(u);
      const dx = sampleDX(u);
      if (Math.abs(dx) < 1e-6) break;
      u -= xErr / dx;
      if (u < 0 || u > 1) break;
    }
    let lo = 0;
    let hi = 1;
    u = t;
    for (let i = 0; i < 16; i++) {
      const x = sampleX(u);
      if (Math.abs(x - t) < 1e-6) break;
      if (x < t) lo = u;
      else hi = u;
      u = (lo + hi) * 0.5;
    }
    return sampleY(u);
  };
}
var easeLayout = cubicBezier(0.16, 1, 0.3, 1);
var easeTab = cubicBezier(0.2, 0, 0, 1);
function shouldAnimateLayout(motion, cause) {
  return motion === "full" && cause === "pointer";
}
function shouldAnimateTab(motion) {
  return motion === "full";
}
function computeReflowTransform(from, to, easedProgress) {
  const clamped = easedProgress <= 0 ? 0 : easedProgress >= 1 ? 1 : easedProgress;
  const rem = 1 - clamped;
  if (rem <= 5e-4) {
    return { tx: 0, ty: 0, clipRight: 0, clipBottom: 0, active: false };
  }
  return {
    tx: (from.x - to.x) * rem,
    ty: (from.y - to.y) * rem,
    clipRight: Math.max(0, (to.w - from.w) * rem),
    clipBottom: Math.max(0, (to.h - from.h) * rem),
    active: true
  };
}
function reflowTransformStyle(tf) {
  if (!tf.active) return "";
  return `transform: translate3d(${tf.tx.toFixed(2)}px, ${tf.ty.toFixed(2)}px, 0); clip-path: inset(0px ${tf.clipRight.toFixed(2)}px ${tf.clipBottom.toFixed(2)}px 0px);`;
}
function computeClippedReflowBox(from, to, easedProgress) {
  const tf = computeReflowTransform(from, to, easedProgress);
  return {
    x: to.x + tf.tx,
    y: to.y + tf.ty,
    w: Math.max(0, to.w - tf.clipRight),
    h: Math.max(0, to.h - tf.clipBottom),
    active: tf.active
  };
}
function lerpRect(current, target, dtSec, speed = GHOST_LERP_SPEED, epsilon = 0.5) {
  const dt = Math.min(0.05, Math.max(1e-3, dtSec));
  const k = 1 - Math.exp(-dt * speed);
  const nx = current.x + (target.x - current.x) * k;
  const ny = current.y + (target.y - current.y) * k;
  const nw = current.w + (target.w - current.w) * k;
  const nh = current.h + (target.h - current.h) * k;
  const maxDelta = Math.max(
    Math.abs(nx - target.x),
    Math.abs(ny - target.y),
    Math.abs(nw - target.w),
    Math.abs(nh - target.h)
  );
  if (maxDelta < epsilon) {
    return {
      rect: { x: target.x, y: target.y, w: target.w, h: target.h },
      settled: true
    };
  }
  return {
    rect: { x: nx, y: ny, w: nw, h: nh },
    settled: false
  };
}
function computeShakeOffset(progress, amplitudePx = 5) {
  if (progress <= 0 || progress >= 1) return 0;
  return Math.sin(progress * Math.PI * 5) * (1 - progress) * amplitudePx;
}
function springFromResponse(responseSec, dampingRatio, mass = 1) {
  const safeResp = Math.max(0.02, responseSec);
  const safeMass = Math.max(0.01, mass);
  const safeZeta = Math.max(0.05, dampingRatio);
  const omega = 2 * Math.PI / safeResp;
  const stiffness = safeMass * omega * omega;
  const damping = 2 * safeZeta * Math.sqrt(stiffness * safeMass);
  return { mass: safeMass, stiffness, damping };
}
function springDampingRatio(params) {
  const denom = 2 * Math.sqrt(Math.max(1e-6, params.stiffness * params.mass));
  return params.damping / denom;
}
function evaluateSpring(tSec, params, initialVelocity = 0) {
  if (tSec <= 0) return { position: 0, velocity: initialVelocity };
  const m = Math.max(1e-4, params.mass);
  const k = Math.max(1e-4, params.stiffness);
  const c = Math.max(0, params.damping);
  const omega = Math.sqrt(k / m);
  const zeta = c / (2 * Math.sqrt(k * m));
  const y0 = -1;
  const v0 = initialVelocity;
  if (zeta < 1 - 1e-4) {
    const omegaD = omega * Math.sqrt(1 - zeta * zeta);
    const decay = Math.exp(-zeta * omega * tSec);
    const cos = Math.cos(omegaD * tSec);
    const sin = Math.sin(omegaD * tSec);
    const a = y0;
    const b = (v0 + zeta * omega * y0) / omegaD;
    const y2 = decay * (a * cos + b * sin);
    const dy2 = decay * ((-zeta * omega * a + omegaD * b) * cos + (-zeta * omega * b - omegaD * a) * sin);
    return { position: 1 + y2, velocity: dy2 };
  }
  if (zeta <= 1 + 1e-4) {
    const decay = Math.exp(-omega * tSec);
    const a = y0;
    const b = v0 + omega * y0;
    const y2 = decay * (a + b * tSec);
    const dy2 = decay * (b - omega * (a + b * tSec));
    return { position: 1 + y2, velocity: dy2 };
  }
  const root = Math.sqrt(zeta * zeta - 1);
  const r1 = -omega * (zeta - root);
  const r2 = -omega * (zeta + root);
  const denom = r1 - r2;
  const c1 = (v0 - r2 * y0) / denom;
  const c2 = (r1 * y0 - v0) / denom;
  const e1 = Math.exp(r1 * tSec);
  const e2 = Math.exp(r2 * tSec);
  const y = c1 * e1 + c2 * e2;
  const dy = c1 * r1 * e1 + c2 * r2 * e2;
  return { position: 1 + y, velocity: dy };
}
function stepSpring1D(current, velocity, target, dtSec, params, posEpsilon = 0.35, velEpsilon = 2) {
  const delta = target - current;
  if (Math.abs(delta) < posEpsilon && Math.abs(velocity) < velEpsilon) {
    return { value: target, velocity: 0, settled: true };
  }
  const dt = Math.min(0.05, Math.max(1e-3, dtSec));
  const m = Math.max(1e-4, params.mass);
  const k = Math.max(1e-4, params.stiffness);
  const c = Math.max(0, params.damping);
  const omega = Math.sqrt(k / m);
  const zeta = c / (2 * Math.sqrt(k * m));
  const y0 = -delta;
  const v0 = velocity;
  let y = 0;
  let dy = 0;
  if (zeta < 1 - 1e-4) {
    const omegaD = omega * Math.sqrt(1 - zeta * zeta);
    const decay = Math.exp(-zeta * omega * dt);
    const cos = Math.cos(omegaD * dt);
    const sin = Math.sin(omegaD * dt);
    const a = y0;
    const b = (v0 + zeta * omega * y0) / omegaD;
    y = decay * (a * cos + b * sin);
    dy = decay * ((-zeta * omega * a + omegaD * b) * cos + (-zeta * omega * b - omegaD * a) * sin);
  } else if (zeta <= 1 + 1e-4) {
    const decay = Math.exp(-omega * dt);
    const a = y0;
    const b = v0 + omega * y0;
    y = decay * (a + b * dt);
    dy = decay * (b - omega * (a + b * dt));
  } else {
    const root = Math.sqrt(zeta * zeta - 1);
    const r1 = -omega * (zeta - root);
    const r2 = -omega * (zeta + root);
    const denom = r1 - r2;
    const c1 = (v0 - r2 * y0) / denom;
    const c2 = (r1 * y0 - v0) / denom;
    const e1 = Math.exp(r1 * dt);
    const e2 = Math.exp(r2 * dt);
    y = c1 * e1 + c2 * e2;
    dy = c1 * r1 * e1 + c2 * r2 * e2;
  }
  const nextVal = target + y;
  if (Math.abs(target - nextVal) < posEpsilon && Math.abs(dy) < velEpsilon) {
    return { value: target, velocity: 0, settled: true };
  }
  return { value: nextVal, velocity: dy, settled: false };
}
function createSpringRectState(rect) {
  return {
    x: rect.x,
    y: rect.y,
    w: rect.w,
    h: rect.h,
    vx: 0,
    vy: 0,
    vw: 0,
    vh: 0
  };
}
function stepSpringRect(state, target, dtSec, params, posEpsilon = 0.4, velEpsilon = 2) {
  const sx = stepSpring1D(state.x, state.vx, target.x, dtSec, params, posEpsilon, velEpsilon);
  const sy = stepSpring1D(state.y, state.vy, target.y, dtSec, params, posEpsilon, velEpsilon);
  const sw = stepSpring1D(state.w, state.vw, target.w, dtSec, params, posEpsilon, velEpsilon);
  const sh = stepSpring1D(state.h, state.vh, target.h, dtSec, params, posEpsilon, velEpsilon);
  const settled = sx.settled && sy.settled && sw.settled && sh.settled;
  const nextState = {
    x: sx.value,
    y: sy.value,
    w: sw.value,
    h: sh.value,
    vx: sx.velocity,
    vy: sy.velocity,
    vw: sw.velocity,
    vh: sh.velocity
  };
  return {
    state: nextState,
    rect: { x: sx.value, y: sy.value, w: sw.value, h: sh.value },
    settled
  };
}
var SPRING_LAYOUT = springFromResponse(0.26, 1);
var SPRING_TAB = springFromResponse(0.17, 1);
var SPRING_RUBBER = springFromResponse(0.32, 0.78);
var ANIMATION_TREE_PARENTS = {
  global: null,
  panes: "global",
  panesIn: "panes",
  panesMove: "panes",
  panesOut: "panes",
  tabs: "global",
  tabsIn: "tabs",
  tabsMove: "tabs",
  tabsOut: "tabs",
  overlays: "global",
  overlaysIn: "overlays",
  overlaysOut: "overlays",
  workspaces: "global",
  fadeSwitch: "global"
};
var DEFAULT_ANIMATION_TREE = {
  global: {
    enabled: true,
    durationMs: LAYOUT_DURATION_MS,
    curve: "outExpo",
    style: "slide",
    minRatio: 1,
    pointerOnly: false
  },
  panes: {
    durationMs: LAYOUT_DURATION_MS,
    curve: "springLayout",
    style: "slide",
    pointerOnly: true
  },
  panesIn: {
    style: "slidefade",
    minRatio: 0.16
  },
  panesMove: {
    style: "slide",
    minRatio: 1
  },
  panesOut: {
    durationMs: RETIRE_DURATION_MS,
    curve: "outExpo",
    style: "popin",
    minRatio: 0.96
  },
  tabs: {
    durationMs: TAB_DURATION_MS,
    curve: "tab",
    style: "slide"
  },
  tabsIn: {
    style: "popin",
    minRatio: 0.88
  },
  tabsMove: {
    curve: "tab",
    style: "slide",
    minRatio: 1
  },
  tabsOut: {
    durationMs: TAB_EXIT_DURATION_MS,
    style: "popin",
    minRatio: 0.86
  },
  overlays: {
    durationMs: 200,
    curve: "layout",
    style: "popin",
    minRatio: 0.95,
    pointerOnly: false
  },
  overlaysIn: {
    durationMs: 200
  },
  overlaysOut: {
    durationMs: 150
  },
  workspaces: {
    durationMs: 240,
    curve: "layout",
    style: "slidefade",
    minRatio: 0.2,
    pointerOnly: true
  },
  fadeSwitch: {
    durationMs: 150,
    curve: "outExpo",
    style: "fade",
    minRatio: 1,
    pointerOnly: false
  }
};
function resolveAnimationLeaf(leaf, motion, cause = "pointer", overrides) {
  const chain = [];
  let cur = leaf;
  while (cur !== null) {
    chain.push(cur);
    cur = ANIMATION_TREE_PARENTS[cur];
  }
  let enabled = true;
  let durationMs = LAYOUT_DURATION_MS;
  let curve = "outExpo";
  let style = "slide";
  let minRatio = 1;
  let pointerOnly = false;
  for (let i = chain.length - 1; i >= 0; i--) {
    const id = chain[i];
    if (!id) continue;
    const base = DEFAULT_ANIMATION_TREE[id];
    if (base) {
      if (base.enabled !== void 0) enabled = base.enabled;
      if (base.durationMs !== void 0) durationMs = base.durationMs;
      if (base.curve !== void 0) curve = base.curve;
      if (base.style !== void 0) style = base.style;
      if (base.minRatio !== void 0) minRatio = base.minRatio;
      if (base.pointerOnly !== void 0) pointerOnly = base.pointerOnly;
    }
    const ov = overrides ? overrides[id] : void 0;
    if (ov) {
      if (ov.enabled !== void 0) enabled = ov.enabled;
      if (ov.durationMs !== void 0) durationMs = ov.durationMs;
      if (ov.curve !== void 0) curve = ov.curve;
      if (ov.style !== void 0) style = ov.style;
      if (ov.minRatio !== void 0) minRatio = ov.minRatio;
      if (ov.pointerOnly !== void 0) pointerOnly = ov.pointerOnly;
    }
  }
  if (motion === "none" || !enabled || pointerOnly && cause === "keyboard") {
    return {
      leaf,
      enabled: false,
      durationMs: 0,
      curve,
      style: "none",
      minRatio: 1,
      pointerOnly
    };
  }
  if (motion === "reduced") {
    if (leaf === "panesIn" || leaf === "panesMove" || leaf === "panesOut" || leaf === "tabsIn" || leaf === "tabsMove" || leaf === "tabsOut" || leaf === "workspaces") {
      return {
        leaf,
        enabled: false,
        durationMs: 0,
        curve,
        style: "none",
        minRatio: 1,
        pointerOnly
      };
    }
    return {
      leaf,
      enabled: true,
      durationMs: Math.min(80, durationMs),
      curve: "outExpo",
      style: "fade",
      minRatio: 1,
      pointerOnly
    };
  }
  return {
    leaf,
    enabled: true,
    durationMs,
    curve,
    style,
    minRatio,
    pointerOnly
  };
}
function springParamsForCurve(curve) {
  if (curve === "springTab") return SPRING_TAB;
  if (curve === "springRubber") return SPRING_RUBBER;
  return SPRING_LAYOUT;
}
function rectOverlapArea(a, b) {
  const xOverlap = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const yOverlap = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  return xOverlap * yOverlap;
}
function inferPaneEntrySide(newPane, beforePanes) {
  let bestDonor = null;
  let bestArea = 0;
  beforePanes.forEach((prev) => {
    const area = rectOverlapArea(newPane, prev);
    if (area > bestArea) {
      bestArea = area;
      bestDonor = prev;
    }
  });
  if (!bestDonor) {
    let bestDist = Infinity;
    const ncx2 = newPane.x + newPane.w * 0.5;
    const ncy2 = newPane.y + newPane.h * 0.5;
    beforePanes.forEach((prev) => {
      const dx = ncx2 - (prev.x + prev.w * 0.5);
      const dy = ncy2 - (prev.y + prev.h * 0.5);
      const d2 = dx * dx + dy * dy;
      if (d2 < bestDist) {
        bestDist = d2;
        bestDonor = prev;
      }
    });
  }
  if (!bestDonor) return "right";
  const donor = bestDonor;
  const ncx = newPane.x + newPane.w * 0.5;
  const ncy = newPane.y + newPane.h * 0.5;
  const dcx = donor.x + donor.w * 0.5;
  const dcy = donor.y + donor.h * 0.5;
  const normDx = (ncx - dcx) / Math.max(1, donor.w);
  const normDy = (ncy - dcy) / Math.max(1, donor.h);
  if (Math.abs(normDx) >= Math.abs(normDy)) {
    return normDx >= 0 ? "right" : "left";
  }
  return normDy >= 0 ? "bottom" : "top";
}
function computePaneEntryFromRect(to, side, startRatio = 0.16) {
  const r = Math.min(0.95, Math.max(0.05, startRatio));
  if (side === "right") {
    const w = to.w * r;
    return { x: to.x + (to.w - w), y: to.y, w, h: to.h };
  }
  if (side === "left") {
    return { x: to.x, y: to.y, w: to.w * r, h: to.h };
  }
  if (side === "bottom") {
    const h = to.h * r;
    return { x: to.x, y: to.y + (to.h - h), w: to.w, h };
  }
  return { x: to.x, y: to.y, w: to.w, h: to.h * r };
}
function computeTabFlipDeltas(prevLefts, nextLefts, thresholdPx = TAB_FLIP_THRESHOLD_PX) {
  const deltas = /* @__PURE__ */ new Map();
  for (const [id, nextLeft] of nextLefts) {
    const prevLeft = prevLefts.get(id);
    if (prevLeft === void 0) continue;
    const dx = prevLeft - nextLeft;
    if (Math.abs(dx) >= thresholdPx) {
      deltas.set(id, dx);
    }
  }
  return deltas;
}
function layoutPaneRectsChanged(before, after, epsilon = 0.5) {
  if (before.size !== after.size) return true;
  for (const [id, rect] of after) {
    const prev = before.get(id);
    if (!prev) return true;
    if (Math.abs(prev.x - rect.x) > epsilon || Math.abs(prev.y - rect.y) > epsilon || Math.abs(prev.w - rect.w) > epsilon || Math.abs(prev.h - rect.h) > epsilon) {
      return true;
    }
  }
  return false;
}

// src/lib/core/utils.ts
var nextAutoPaneSeq = 0;
function ensureTabGroupIds(root, prevRoot) {
  if (!root) return;
  const usedIds = /* @__PURE__ */ new Set();
  const collectIds = (node) => {
    if (nodeConfigType(node) === "split") {
      for (const child of node.views) collectIds(child);
      return;
    }
    const group = node;
    if (typeof group.id === "string" && group.id.length > 0) {
      usedIds.add(group.id);
    }
  };
  collectIds(root);
  const prevCandidates = [];
  if (prevRoot) {
    const collectPrev = (node) => {
      if (nodeConfigType(node) === "split") {
        for (const child of node.views) collectPrev(child);
        return;
      }
      const group = node;
      if (typeof group.id === "string" && group.id.length > 0) {
        prevCandidates.push({ id: group.id, tabs: new Set(group.tabs), claimed: false });
      }
    };
    collectPrev(prevRoot);
  }
  const seenInThisPass = /* @__PURE__ */ new Set();
  const claimPrev = (group) => {
    let best = null;
    let bestScore = 0;
    for (const candidate of prevCandidates) {
      if (candidate.claimed || seenInThisPass.has(candidate.id)) continue;
      let score = 0;
      for (const tabId of group.tabs) {
        if (candidate.tabs.has(tabId)) score++;
      }
      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }
    if (best) {
      best.claimed = true;
      return best.id;
    }
    return null;
  };
  const walk = (node) => {
    if (nodeConfigType(node) === "split") {
      for (const child of node.views) walk(child);
      return;
    }
    const group = node;
    if (typeof group.id === "string" && group.id.length > 0 && !seenInThisPass.has(group.id)) {
      seenInThisPass.add(group.id);
      usedIds.add(group.id);
      for (const candidate of prevCandidates) {
        if (candidate.id === group.id) candidate.claimed = true;
      }
      return;
    }
    const reused = claimPrev(group);
    if (reused) {
      group.id = reused;
    } else {
      let id;
      do {
        nextAutoPaneSeq += 1;
        id = `hl-pane-${nextAutoPaneSeq}`;
      } while (usedIds.has(id));
      group.id = id;
    }
    usedIds.add(group.id);
    seenInThisPass.add(group.id);
  };
  walk(root);
}
function simplifyTabGroup(tabGroup, nodeParentMap, config) {
  if (tabGroup.tabs.length > 0) return;
  const parent = nodeParentMap.get(tabGroup);
  if (!parent) {
    config.root = void 0;
    return;
  }
  parent.parent.views.splice(parent.index, 1);
  parent.parent.splitPoints.splice(Math.min(parent.index, parent.parent.splitPoints.length - 1), 1);
  const simplifySplit = (split) => {
    if (split.views.length > 1) return;
    const splitParent = nodeParentMap.get(split);
    if (split.views.length === 0) {
      if (splitParent) {
        splitParent.parent.views.splice(splitParent.index, 1);
        splitParent.parent.splitPoints.splice(
          Math.min(splitParent.index, splitParent.parent.splitPoints.length - 1),
          1
        );
        simplifySplit(splitParent.parent);
      } else {
        config.root = void 0;
      }
      return;
    }
    const only = split.views[0];
    if (splitParent) {
      splitParent.parent.views[splitParent.index] = only;
      simplifySplit(splitParent.parent);
    } else {
      config.root = only;
    }
  };
  simplifySplit(parent.parent);
}
function nodeConfigType(config) {
  if ("splitPoints" in config) {
    return "split";
  } else {
    return "tabGroup";
  }
}
function buildNodeParentMap(root) {
  const map = /* @__PURE__ */ new Map();
  function walk(node, parent = null) {
    if (parent) map.set(node, parent);
    if (nodeConfigType(node) === "split") {
      const split = node;
      for (let i = 0; i < split.views.length; i++) {
        walk(split.views[i], { parent: split, index: i });
      }
    }
  }
  walk(root);
  return map;
}
function areConfigsEquivalent(config1, config2) {
  var _a, _b;
  if (config1.maximizedView !== config2.maximizedView) return false;
  if (config1.maximizeMode !== config2.maximizeMode) return false;
  if (config1.root === void 0 !== (config2.root === void 0)) return false;
  const popouts1 = [...(_a = config1.popouts) != null ? _a : []].sort();
  const popouts2 = [...(_b = config2.popouts) != null ? _b : []].sort();
  if (popouts1.length !== popouts2.length) return false;
  for (let i = 0; i < popouts1.length; i++) {
    if (popouts1[i] !== popouts2[i]) return false;
  }
  const areNodeConfigsEquivalent = (node1, node2) => {
    const node_type = nodeConfigType(node1);
    if (node_type !== nodeConfigType(node2)) return false;
    return node_type === "split" ? areSplitConfigsEquivalent(node1, node2) : areTabGroupConfigsEquivalent(node1, node2);
  };
  const areSplitConfigsEquivalent = (split1, split2) => {
    if (split1.direction !== split2.direction) return false;
    if (split1.splitPoints.length !== split2.splitPoints.length) return false;
    for (let i = 0; i < split1.splitPoints.length; i++) {
      if (split1.splitPoints[i] !== split2.splitPoints[i]) return false;
    }
    if (split1.views.length !== split2.views.length) return false;
    for (let i = 0; i < split1.views.length; i++) {
      if (!areNodeConfigsEquivalent(split1.views[i], split2.views[i])) return false;
    }
    return true;
  };
  const areTabGroupConfigsEquivalent = (tabGroup1, tabGroup2) => {
    var _a2, _b2;
    if (tabGroup1.id && tabGroup2.id && tabGroup1.id !== tabGroup2.id) return false;
    if (((_a2 = tabGroup1.locked) != null ? _a2 : false) !== ((_b2 = tabGroup2.locked) != null ? _b2 : false)) return false;
    if (tabGroup1.grouped !== false !== (tabGroup2.grouped !== false)) return false;
    if (tabGroup1.activeTabIndex !== tabGroup2.activeTabIndex) return false;
    if (tabGroup1.tabs.length !== tabGroup2.tabs.length) return false;
    for (let i = 0; i < tabGroup1.tabs.length; i++) {
      if (tabGroup1.tabs[i] !== tabGroup2.tabs[i]) return false;
    }
    return true;
  };
  if (config1.root === void 0) return true;
  return areNodeConfigsEquivalent(config1.root, config2.root);
}
function copyLayoutActivation(dst, src) {
  if (src.maximizedView) dst.maximizedView = src.maximizedView;
  else delete dst.maximizedView;
  if (src.maximizeMode) dst.maximizeMode = src.maximizeMode;
  else delete dst.maximizeMode;
}
function mirrorActiveTabIndices(dst, src) {
  if (src.root === void 0 !== (dst.root === void 0)) return false;
  if (!src.root || !dst.root) {
    copyLayoutActivation(dst, src);
    return true;
  }
  const mirrorNodes = (from, to) => {
    var _a, _b;
    const fromType = nodeConfigType(from);
    const toType = nodeConfigType(to);
    if (fromType !== toType) return false;
    if (fromType === "tabGroup") {
      const fromGroup = from;
      const toGroup = to;
      if (((_a = fromGroup.locked) != null ? _a : false) !== ((_b = toGroup.locked) != null ? _b : false)) return false;
      if (fromGroup.grouped !== false !== (toGroup.grouped !== false)) return false;
      if (fromGroup.tabs.length !== toGroup.tabs.length) return false;
      const liveIds = new Set(toGroup.tabs);
      if (liveIds.size !== toGroup.tabs.length) return false;
      for (const id of fromGroup.tabs) {
        if (!liveIds.has(id)) return false;
      }
      for (let i = 0; i < fromGroup.tabs.length; i++) {
        toGroup.tabs[i] = fromGroup.tabs[i];
      }
      if (fromGroup.id && !toGroup.id) toGroup.id = fromGroup.id;
      toGroup.activeTabIndex = fromGroup.activeTabIndex;
      return true;
    }
    const fromSplit = from;
    const toSplit = to;
    if (fromSplit.direction !== toSplit.direction) return false;
    if (fromSplit.splitPoints.length !== toSplit.splitPoints.length) return false;
    for (let i = 0; i < fromSplit.splitPoints.length; i++) {
      if (fromSplit.splitPoints[i] !== toSplit.splitPoints[i]) return false;
    }
    if (fromSplit.views.length !== toSplit.views.length) return false;
    for (let i = 0; i < fromSplit.views.length; i++) {
      if (!mirrorNodes(fromSplit.views[i], toSplit.views[i])) return false;
    }
    return true;
  };
  if (!mirrorNodes(src.root, dst.root)) return false;
  copyLayoutActivation(dst, src);
  return true;
}
function validateConfig(config, views, options = {}) {
  var _a;
  const { minWidthRatio = DEFAULT_MIN_WIDTH_RATIO, minHeightRatio = DEFAULT_MIN_HEIGHT_RATIO } = options;
  if (config.maximizedView && !views.get(config.maximizedView)) {
    throw new Error(`unknown maximizedView id "${config.maximizedView}"`);
  }
  for (const id of (_a = config.popouts) != null ? _a : []) {
    if (!views.get(id)) throw new Error(`unknown popout id "${id}"`);
  }
  if (!config.root) return;
  const seenIds = /* @__PURE__ */ new Set();
  const validateTabGroup = (tabGroup) => {
    if (tabGroup.id !== void 0 && (typeof tabGroup.id !== "string" || tabGroup.id.length === 0)) {
      throw new Error("tabGroup.id must be a non-empty string");
    }
    if (tabGroup.activeTabIndex < 0 || tabGroup.activeTabIndex >= tabGroup.tabs.length) {
      throw new Error("activeTabIndex out of range");
    }
    if (tabGroup.grouped !== void 0 && typeof tabGroup.grouped !== "boolean") {
      throw new Error("tabGroup.grouped must be a boolean");
    }
    if (tabGroup.grouped === false && tabGroup.tabs.length !== 1) {
      throw new Error("ungrouped panes must hold exactly one tab");
    }
    for (const id of tabGroup.tabs) {
      if (!views.get(id)) throw new Error(`unknown tab id "${id}"`);
      if (seenIds.has(id)) throw new Error(`duplicate tab id "${id}"`);
      seenIds.add(id);
    }
  };
  const validateSplit = (split) => {
    var _a2;
    if (split.splitPoints.length !== split.views.length - 1) {
      throw new Error("splitPoints.length must equal views.length - 1");
    }
    const minRatio = split.direction === "horizontal" ? minWidthRatio : minHeightRatio;
    for (let i = 0; i < split.splitPoints.length; i++) {
      const point = split.splitPoints[i];
      const prev = (_a2 = split.splitPoints[i - 1]) != null ? _a2 : 0;
      if (point < prev + minRatio || point > 1 - minRatio) {
        throw new Error("splitPoints violate minRatio constraints");
      }
    }
    for (const child of split.views) {
      validateNode(child);
    }
  };
  const validateNode = (node) => nodeConfigType(node) === "split" ? validateSplit(node) : validateTabGroup(node);
  validateNode(config.root);
}
function parseNodeConfig(object, path) {
  try {
    return parseSplitConfig(object, path);
  } catch (e) {
    return parseTabGroupConfig(object, path);
  }
}
function parseSplitConfig(object, path) {
  if (typeof object !== "object" || object === null) throw new Error(`${path}: expected an object`);
  const obj = object;
  const { direction, views, splitPoints } = obj;
  if (direction !== "horizontal" && direction !== "vertical")
    throw new Error(`${path}.direction: expected "horizontal" or "vertical"`);
  if (!Array.isArray(views) || views.length < 2)
    throw new Error(`${path}.views: expected an array of at least 2 elements`);
  if (!Array.isArray(splitPoints) || splitPoints.length < 1)
    throw new Error(`${path}.splitPoints: expected a non-empty array`);
  for (let i = 0; i < splitPoints.length; i++) {
    if (typeof splitPoints[i] !== "number")
      throw new Error(`${path}.splitPoints[${i}]: expected a number`);
  }
  return {
    direction,
    views: views.map((v, i) => parseNodeConfig(v, `${path}.views[${i}]`)),
    splitPoints: [...splitPoints]
  };
}
function parseTabGroupConfig(object, path) {
  if (typeof object !== "object" || object === null) throw new Error(`${path}: expected an object`);
  const { id, tabs, activeTabIndex, locked, grouped } = object;
  if (id !== void 0 && (typeof id !== "string" || id.length === 0))
    throw new Error(`${path}.id: expected a non-empty string`);
  if (!Array.isArray(tabs) || tabs.length < 1)
    throw new Error(`${path}.tabs: expected a non-empty array`);
  if (typeof activeTabIndex !== "number")
    throw new Error(`${path}.activeTabIndex: expected a number`);
  if (locked !== void 0 && typeof locked !== "boolean")
    throw new Error(`${path}.locked: expected a boolean`);
  if (grouped !== void 0 && typeof grouped !== "boolean")
    throw new Error(`${path}.grouped: expected a boolean`);
  if (grouped === false && tabs.length !== 1)
    throw new Error(`${path}.grouped: ungrouped panes must hold exactly one tab`);
  return __spreadValues(__spreadValues(__spreadProps(__spreadValues({}, typeof id === "string" ? { id: parseId(id, `${path}.id`) } : {}), {
    tabs: tabs.map((t, i) => parseId(t, `${path}.tabs[${i}]`)),
    activeTabIndex
  }), typeof locked === "boolean" ? { locked } : {}), grouped === false ? { grouped: false } : {});
}
function parseId(object, path) {
  if (!object || typeof object !== "string")
    throw new Error(`${path}: expected a non-empty string`);
  return object;
}
function parseLayoutConfig(object) {
  if (typeof object !== "object" || object === null) throw new Error("root: expected an object");
  const { root, maximizedView, maximizeMode, popouts } = object;
  const result = {};
  if (root != null) result.root = parseNodeConfig(root, "config.root");
  if (maximizedView != null) result.maximizedView = parseId(maximizedView, "config.maximizedView");
  if (maximizeMode === "tab" || maximizeMode === "pane") result.maximizeMode = maximizeMode;
  if (Array.isArray(popouts) && popouts.length > 0)
    result.popouts = popouts.map((p, i) => parseId(p, `config.popouts[${i}]`));
  return result;
}
function cloneConfig(config) {
  const cloneNodeConfig = (node) => {
    return nodeConfigType(node) === "split" ? cloneSplitConfig(node) : cloneTabGroupConfig(node);
  };
  const cloneSplitConfig = (split) => {
    return {
      direction: split.direction,
      views: split.views.map(cloneNodeConfig),
      splitPoints: [...split.splitPoints]
    };
  };
  const cloneTabGroupConfig = (tabGroup) => {
    return __spreadValues(__spreadValues(__spreadProps(__spreadValues({}, tabGroup.id ? { id: tabGroup.id } : {}), {
      tabs: [...tabGroup.tabs],
      activeTabIndex: tabGroup.activeTabIndex
    }), typeof tabGroup.locked === "boolean" ? { locked: tabGroup.locked } : {}), tabGroup.grouped === false ? { grouped: false } : {});
  };
  return __spreadValues(__spreadValues(__spreadValues(__spreadValues({}, config.root ? { root: cloneNodeConfig(config.root) } : {}), config.maximizedView ? { maximizedView: config.maximizedView } : {}), config.maximizeMode ? { maximizeMode: config.maximizeMode } : {}), config.popouts && config.popouts.length > 0 ? { popouts: [...config.popouts] } : {});
}

// src/lib/core/grouping.ts
function paneMidpoint(parent) {
  var _a, _b;
  return (((_a = parent.parent.splitPoints[parent.index - 1]) != null ? _a : 0) + ((_b = parent.parent.splitPoints[parent.index]) != null ? _b : 1)) / 2;
}
function isPaneGrouped(pane) {
  return !pane || pane.grouped !== false;
}
function paneTabBarHeight(pane, baseHeight) {
  return isPaneGrouped(pane) ? Math.max(0, Number(baseHeight) || 0) : 0;
}
function findPaneById(node, paneId) {
  if (!node) return null;
  if (nodeConfigType(node) === "tabGroup") {
    const group = node;
    return group.id === paneId ? group : null;
  }
  const split = node;
  for (let i = 0; i < split.views.length; i++) {
    const found = findPaneById(split.views[i], paneId);
    if (found) return found;
  }
  return null;
}
function markGrouped(pane) {
  if (pane.grouped === false) delete pane.grouped;
}
function markUngrouped(pane) {
  pane.grouped = false;
  pane.activeTabIndex = 0;
}
function groupPaneIfNeeded(pane) {
  if (pane.tabs.length > 1) markGrouped(pane);
}
function nearestPaneSide(pane, point) {
  const dLeft = point.x - pane.x;
  const dRight = pane.x + pane.w - point.x;
  const dTop = point.y - pane.y;
  const dBottom = pane.y + pane.h - point.y;
  let minD = dLeft;
  let side = "left";
  if (dRight < minD) {
    minD = dRight;
    side = "right";
  }
  if (dTop < minD) {
    minD = dTop;
    side = "top";
  }
  if (dBottom < minD) {
    side = "bottom";
  }
  return side;
}
function fitCount(span, min, gap) {
  return Math.floor((span + gap) / (min + gap));
}
function dissolvePaneGroup(config, paneId, opts) {
  if (!config.root) return null;
  const next = cloneConfig(config);
  const pane = findPaneById(next.root, paneId);
  if (!pane || pane.tabs.length < 2) return null;
  const gap = opts.gap !== void 0 ? opts.gap : 6;
  const minPaneW = opts.minPaneW !== void 0 ? opts.minPaneW : 180;
  const minPaneH = opts.minPaneH !== void 0 ? opts.minPaneH : 120;
  let dir = opts.paneWidth >= opts.paneHeight ? "horizontal" : "vertical";
  let fit = fitCount(dir === "horizontal" ? opts.paneWidth : opts.paneHeight, dir === "horizontal" ? minPaneW : minPaneH, gap);
  if (fit < 2) {
    dir = dir === "horizontal" ? "vertical" : "horizontal";
    fit = fitCount(dir === "horizontal" ? opts.paneWidth : opts.paneHeight, dir === "horizontal" ? minPaneW : minPaneH, gap);
    if (fit < 2) return null;
  }
  const tabsCopy = [...pane.tabs];
  const k = Math.min(tabsCopy.length, fit);
  const parentMap = next.root ? buildNodeParentMap(next.root) : /* @__PURE__ */ new Map();
  const parent = parentMap.get(pane);
  const children = [];
  const splitPoints = [];
  for (let i = 0; i < k; i++) {
    const chunk = i === k - 1 ? tabsCopy.slice(i) : [tabsCopy[i]];
    if (i === 0) {
      pane.tabs = chunk;
      pane.activeTabIndex = 0;
      markGrouped(pane);
      children.push(pane);
    } else {
      children.push({ tabs: chunk, activeTabIndex: 0 });
    }
    if (i < k - 1) splitPoints.push(Number(((i + 1) / k).toFixed(4)));
  }
  const newSplit = {
    direction: dir,
    views: children,
    splitPoints
  };
  if (parent) parent.parent.views[parent.index] = newSplit;
  else next.root = newSplit;
  ensureTabGroupIds(next.root, config.root);
  return next;
}
function togglePaneGrouping(config, paneId, opts) {
  if (!config.root) return null;
  const pane = findPaneById(config.root, paneId);
  if (!pane) return null;
  if (!isPaneGrouped(pane)) {
    const next2 = cloneConfig(config);
    const target2 = findPaneById(next2.root, paneId);
    if (!target2) return null;
    markGrouped(target2);
    return next2;
  }
  if (pane.tabs.length > 1) return dissolvePaneGroup(config, paneId, opts);
  const next = cloneConfig(config);
  const target = findPaneById(next.root, paneId);
  if (!target || target.tabs.length !== 1) return null;
  markUngrouped(target);
  return next;
}
function leavePaneGroup(config, paneId, opts) {
  if (!config.root) return null;
  const next = cloneConfig(config);
  const pane = findPaneById(next.root, paneId);
  if (!pane || pane.tabs.length < 2) return null;
  const gap = opts.gap !== void 0 ? opts.gap : 6;
  const minPaneW = opts.minPaneW !== void 0 ? opts.minPaneW : 180;
  const minPaneH = opts.minPaneH !== void 0 ? opts.minPaneH : 120;
  const canH = fitCount(opts.paneWidth, minPaneW, gap) >= 2;
  const canV = fitCount(opts.paneHeight, minPaneH, gap) >= 2;
  if (!canH && !canV) return null;
  const dir = canH && opts.paneWidth >= opts.paneHeight ? "horizontal" : canV ? "vertical" : "horizontal";
  const activeIndex = pane.activeTabIndex;
  const tabId = pane.tabs[activeIndex];
  pane.tabs.splice(activeIndex, 1);
  pane.activeTabIndex = Math.min(activeIndex, pane.tabs.length - 1);
  markGrouped(pane);
  const moved = { tabs: [tabId], activeTabIndex: 0 };
  const parentMap = next.root ? buildNodeParentMap(next.root) : /* @__PURE__ */ new Map();
  const parent = parentMap.get(pane);
  if (parent) {
    if (parent.parent.direction === dir) {
      parent.parent.views.splice(parent.index + 1, 0, moved);
      parent.parent.splitPoints.splice(parent.index, 0, paneMidpoint(parent));
    } else {
      parent.parent.views[parent.index] = {
        direction: dir,
        views: [pane, moved],
        splitPoints: [0.5]
      };
    }
  } else {
    next.root = {
      direction: dir,
      views: [pane, moved],
      splitPoints: [0.5]
    };
  }
  ensureTabGroupIds(next.root, config.root);
  return next;
}

// src/lib/core/operations.ts
var FIBONACCI_MAJOR_RATIO = 1 / ((1 + Math.sqrt(5)) / 2);
var FIBONACCI_MINOR_RATIO = 1 - FIBONACCI_MAJOR_RATIO;
function fibonacciPaneDirection(tabGroup, nodeParentMap) {
  const parent = nodeParentMap.get(tabGroup);
  if (!parent) return "right";
  return parent.parent.direction === "horizontal" ? "up" : "left";
}
function fibonacciSplitPointForDirection(direction) {
  const isFirst = direction === "left" || direction === "up";
  return isFirst ? FIBONACCI_MINOR_RATIO : FIBONACCI_MAJOR_RATIO;
}
var DEFAULT_MAX_DEPTH = 6;
function splitAxis(direction) {
  return direction === "left" || direction === "right" ? "horizontal" : "vertical";
}
function asTabIds(tabs) {
  return tabs;
}
function resolveOptions(options = {}) {
  var _a, _b, _c;
  return {
    maxDepth: (_a = options.maxDepth) != null ? _a : DEFAULT_MAX_DEPTH,
    minWidthRatio: (_b = options.minWidthRatio) != null ? _b : DEFAULT_MIN_WIDTH_RATIO,
    minHeightRatio: (_c = options.minHeightRatio) != null ? _c : DEFAULT_MIN_HEIGHT_RATIO
  };
}
function getNodeDepth(node, nodeParentMap, depth = 1) {
  const parent = nodeParentMap.get(node);
  if (!parent) return depth;
  return getNodeDepth(parent.parent, nodeParentMap, depth + 1);
}
function findFirstTabGroup(node) {
  if (nodeConfigType(node) === "tabGroup") return node;
  return findFirstTabGroup(node.views[0]);
}
function findTabGroupForViewId(node, viewId) {
  if (nodeConfigType(node) === "tabGroup") {
    const tabGroup = node;
    return tabGroup.tabs.includes(viewId) ? tabGroup : null;
  }
  for (const child of node.views) {
    const found = findTabGroupForViewId(child, viewId);
    if (found) return found;
  }
  return null;
}
function collectTabViewIds(config) {
  const ids = [];
  if (!config.root) return ids;
  const walk = (node) => {
    if (nodeConfigType(node) === "tabGroup") {
      for (const id of node.tabs) ids.push(id);
      return;
    }
    for (const child of node.views) walk(child);
  };
  walk(config.root);
  return ids;
}
function paneMidpoint2(parent) {
  var _a, _b;
  return (((_a = parent.parent.splitPoints[parent.index - 1]) != null ? _a : 0) + ((_b = parent.parent.splitPoints[parent.index]) != null ? _b : 1)) / 2;
}
function canSplitTabGroup(tabGroup, splitDirection, nodeParentMap, options = {}) {
  var _a, _b;
  const { maxDepth, minWidthRatio, minHeightRatio } = resolveOptions(options);
  const parent = nodeParentMap.get(tabGroup);
  if ((parent == null ? void 0 : parent.parent.direction) === splitDirection) {
    const minRatio = splitDirection === "horizontal" ? minWidthRatio : minHeightRatio;
    return (((_a = parent.parent.splitPoints[parent.index]) != null ? _a : 1) - ((_b = parent.parent.splitPoints[parent.index - 1]) != null ? _b : 0)) / 2 >= minRatio;
  }
  return getNodeDepth(tabGroup, nodeParentMap) + 1 <= maxDepth;
}
function repairSplitPoints(node, options = {}) {
  var _a, _b;
  const { minWidthRatio, minHeightRatio } = resolveOptions(options);
  if (nodeConfigType(node) === "tabGroup") return;
  const split = node;
  const minRatio = split.direction === "horizontal" ? minWidthRatio : minHeightRatio;
  for (let i = 0; i < split.splitPoints.length; i++) {
    const lower = ((_a = split.splitPoints[i - 1]) != null ? _a : 0) + minRatio;
    const upper = ((_b = split.splitPoints[i + 1]) != null ? _b : 1) - minRatio;
    const clamped = Number(Math.min(Math.max(split.splitPoints[i], lower), upper).toFixed(4));
    split.splitPoints[i] = clamped;
  }
  for (const child of split.views) repairSplitPoints(child, options);
}
function splitSingleTabGroupInLayout(config, tabGroup, direction, newViewId, options = {}, initialSplitPoint = 0.5) {
  if (!config.root) return { config, newViewId: null };
  const splitDirection = splitAxis(direction);
  const nodeParentMap = buildNodeParentMap(config.root);
  if (!canSplitTabGroup(tabGroup, splitDirection, nodeParentMap, options)) {
    return { config, newViewId: null };
  }
  const newGroup = { tabs: [newViewId], activeTabIndex: 0 };
  const parent = nodeParentMap.get(tabGroup);
  const isFirst = direction === "left" || direction === "up";
  if (!parent || parent.parent.direction !== splitDirection) {
    const split = {
      direction: splitDirection,
      views: isFirst ? [newGroup, tabGroup] : [tabGroup, newGroup],
      splitPoints: [initialSplitPoint]
    };
    if (parent) {
      parent.parent.views[parent.index] = split;
    } else {
      config.root = split;
    }
  } else {
    const insertIndex = parent.index + (isFirst ? 0 : 1);
    parent.parent.views.splice(insertIndex, 0, newGroup);
    parent.parent.splitPoints.splice(parent.index, 0, paneMidpoint2(parent));
  }
  if (config.root) repairSplitPoints(config.root, options);
  return { config, newViewId };
}
function splitNewPaneInLayout(config, activeTabId, direction, newViewId, options = {}) {
  if (!config.root) return { config, newViewId: null };
  const group = findTabGroupForViewId(config.root, activeTabId);
  if (!group) return { config, newViewId: null };
  const next = cloneConfig(config);
  const clonedGroup = findTabGroupForViewId(next.root, activeTabId);
  if (!clonedGroup) return { config, newViewId: null };
  return splitSingleTabGroupInLayout(next, clonedGroup, direction, newViewId, options);
}
function splitFibonacciNewPaneInLayout(config, activeTabId, newViewId, options = {}) {
  if (!config.root) return { config, newViewId: null };
  const group = findTabGroupForViewId(config.root, activeTabId);
  if (!group) return { config, newViewId: null };
  const next = cloneConfig(config);
  const clonedGroup = findTabGroupForViewId(next.root, activeTabId);
  if (!clonedGroup) return { config, newViewId: null };
  const nodeParentMap = buildNodeParentMap(next.root);
  const direction = fibonacciPaneDirection(clonedGroup, nodeParentMap);
  return splitSingleTabGroupInLayout(
    next,
    clonedGroup,
    direction,
    newViewId,
    options,
    fibonacciSplitPointForDirection(direction)
  );
}
function splitViewInLayout(config, viewId, direction, options = {}) {
  const next = cloneConfig(config);
  if (!next.root) return config;
  const tabGroup = findTabGroupForViewId(next.root, viewId);
  if (!tabGroup || tabGroup.tabs.length <= 1) return config;
  const tabIndex = tabGroup.tabs.indexOf(viewId);
  if (tabIndex === -1) return config;
  const splitDirection = splitAxis(direction);
  const nodeParentMap = buildNodeParentMap(next.root);
  if (!canSplitTabGroup(tabGroup, splitDirection, nodeParentMap, options)) return config;
  const tabToSplitOut = tabGroup.tabs[tabIndex];
  const oldActiveTabIndex = tabGroup.activeTabIndex;
  const newTabGroup = { tabs: [tabToSplitOut], activeTabIndex: 0 };
  const parent = nodeParentMap.get(tabGroup);
  const isCurrentTabFirst = direction === "left" || direction === "up";
  const createsNestedSplit = !parent || parent.parent.direction !== splitDirection;
  tabGroup.tabs = asTabIds(tabGroup.tabs.filter((_, index) => index !== tabIndex));
  tabGroup.activeTabIndex = Math.min(oldActiveTabIndex, tabGroup.tabs.length - 1);
  if (createsNestedSplit) {
    const split = {
      direction: splitDirection,
      views: isCurrentTabFirst ? [newTabGroup, tabGroup] : [tabGroup, newTabGroup],
      splitPoints: [0.5]
    };
    const tabgroupParent = nodeParentMap.get(tabGroup);
    if (tabgroupParent) {
      tabgroupParent.parent.views[tabgroupParent.index] = split;
    } else {
      next.root = split;
    }
  } else if (parent) {
    const insertIndex = parent.index + (isCurrentTabFirst ? 0 : 1);
    parent.parent.views.splice(insertIndex, 0, newTabGroup);
    parent.parent.splitPoints.splice(parent.index, 0, paneMidpoint2(parent));
  }
  if (next.root) repairSplitPoints(next.root, options);
  return next;
}
function viewsShareTabGroup(root, anchorId, viewId) {
  if (!root) return false;
  const group = findTabGroupForViewId(root, anchorId);
  return group ? group.tabs.includes(viewId) : false;
}
function nodeContainsViewId(node, viewId, groupLayouts) {
  const walk = (n) => {
    if (nodeConfigType(n) === "tabGroup") {
      const group = n;
      if (group.tabs.includes(viewId)) return true;
      if (!groupLayouts) return false;
      for (const tabId of group.tabs) {
        const inner = resolveGroupLayout(groupLayouts, tabId);
        if ((inner == null ? void 0 : inner.root) && walk(inner.root)) return true;
      }
      return false;
    }
    for (const child of n.views) {
      if (walk(child)) return true;
    }
    return false;
  };
  return walk(node);
}
function resolveGroupLayout(groupLayouts, tabId) {
  var _a, _b;
  const plain = tabId.startsWith("group:") ? tabId.slice(6) : tabId;
  return (_b = (_a = groupLayouts[plain]) != null ? _a : groupLayouts[tabId]) != null ? _b : groupLayouts[`group:${plain}`];
}
function isMaximizedForView(config, viewId, mode) {
  var _a;
  if (!config.maximizedView || ((_a = config.maximizeMode) != null ? _a : "tab") !== mode) return false;
  if (mode === "tab") return config.maximizedView === viewId;
  if (!config.root) return false;
  return viewsShareTabGroup(config.root, config.maximizedView, viewId);
}
function toggleMaximizedView(config, viewId, mode = "tab") {
  var _a;
  const next = cloneConfig(config);
  const activeMode = (_a = next.maximizeMode) != null ? _a : "tab";
  if (next.maximizedView && activeMode === mode && (mode === "tab" ? next.maximizedView === viewId : viewsShareTabGroup(next.root, next.maximizedView, viewId))) {
    delete next.maximizedView;
    delete next.maximizeMode;
    return next;
  }
  next.maximizedView = viewId;
  next.maximizeMode = mode;
  return next;
}
function activateTabInLayout(config, viewId, options) {
  const next = cloneConfig(config);
  if (!next.root || !findTabGroupForViewId(next.root, viewId)) return config;
  const group = findTabGroupForViewId(next.root, viewId);
  group.activeTabIndex = group.tabs.indexOf(viewId);
  if ((options == null ? void 0 : options.maximize) || next.maximizedView) next.maximizedView = viewId;
  return next;
}
function selectAdjacentTabInLayout(config, activeTabId, delta) {
  const next = cloneConfig(config);
  if (!next.root) return config;
  const group = findTabGroupForViewId(next.root, activeTabId);
  if (!group || group.tabs.length <= 1) return config;
  const currentIndex = group.tabs.indexOf(activeTabId);
  const from = currentIndex >= 0 ? currentIndex : group.activeTabIndex;
  group.activeTabIndex = (from + delta + group.tabs.length) % group.tabs.length;
  const nextId = group.tabs[group.activeTabIndex];
  if (next.maximizedView) next.maximizedView = nextId;
  return next;
}
var GROUP_VIEW_PREFIX = "group:";
function isGroupViewId(id) {
  return typeof id === "string" && id.startsWith(GROUP_VIEW_PREFIX);
}
function toGroupViewId(id) {
  return `${GROUP_VIEW_PREFIX}${id}`;
}
function toGroupId(viewId) {
  return isGroupViewId(viewId) ? viewId.slice(GROUP_VIEW_PREFIX.length) : null;
}
function collectTabsInOrder(node) {
  const tabs = [];
  const walk = (n) => {
    if (nodeConfigType(n) === "tabGroup") {
      for (const id of n.tabs) tabs.push(id);
      return;
    }
    for (const child of n.views) walk(child);
  };
  walk(node);
  return tabs;
}
function primaryActiveTabId(config) {
  var _a, _b;
  if (!config.root) return null;
  if (config.maximizedView) return config.maximizedView;
  const group = findFirstTabGroup(config.root);
  if (!group || group.tabs.length === 0) return null;
  return (_b = (_a = group.tabs[group.activeTabIndex]) != null ? _a : group.tabs[0]) != null ? _b : null;
}
function tabGroupContainsActiveView(tabGroup, activeViewId, groupLayouts) {
  var _a;
  if (!activeViewId) return false;
  if (tabGroup.tabs.includes(activeViewId)) return true;
  if (!groupLayouts) return false;
  for (const tabId of tabGroup.tabs) {
    const isPrefixed = tabId.startsWith(GROUP_VIEW_PREFIX);
    const groupId = isPrefixed ? tabId.slice(GROUP_VIEW_PREFIX.length) : tabId;
    const inner = (_a = groupLayouts[groupId]) != null ? _a : groupLayouts[tabId];
    if ((inner == null ? void 0 : inner.root) && findTabGroupForViewId(inner.root, activeViewId)) return true;
  }
  return false;
}
function resolveOuterScopeGroup(config, activeViewId, groupLayouts, activeGroupViewId) {
  if (!config.root) return null;
  if (activeGroupViewId && (activeGroupViewId.startsWith(GROUP_VIEW_PREFIX) || groupLayouts[activeGroupViewId])) {
    const tg = findTabGroupForViewId(config.root, activeGroupViewId);
    if (tg) return tg;
  }
  if (activeViewId.startsWith(GROUP_VIEW_PREFIX) || groupLayouts[activeViewId]) {
    const tg = findTabGroupForViewId(config.root, activeViewId);
    if (tg) return tg;
  }
  let current = activeViewId;
  const visited = /* @__PURE__ */ new Set();
  while (current && !visited.has(current)) {
    visited.add(current);
    const tg = findTabGroupForViewId(config.root, current);
    if (tg) return tg;
    let nextCurrent = null;
    for (const [groupId, inner] of Object.entries(groupLayouts)) {
      if ((inner == null ? void 0 : inner.root) && findTabGroupForViewId(inner.root, current)) {
        const groupViewId = groupId.startsWith(GROUP_VIEW_PREFIX) ? groupId : `${GROUP_VIEW_PREFIX}${groupId}`;
        nextCurrent = groupViewId;
        break;
      }
    }
    if (!nextCurrent) break;
    current = nextCurrent;
  }
  return findTabGroupForViewId(config.root, activeViewId);
}
function expandTabNav(tabId, parentGroupId, groupLayouts, seen = /* @__PURE__ */ new Set()) {
  var _a;
  if (seen.has(tabId)) return [];
  seen.add(tabId);
  const isPrefixed = tabId.startsWith(GROUP_VIEW_PREFIX);
  const groupId = isPrefixed ? tabId.slice(GROUP_VIEW_PREFIX.length) : tabId;
  const inner = (_a = groupLayouts[groupId]) != null ? _a : groupLayouts[tabId];
  if (!(inner == null ? void 0 : inner.root)) {
    return [{ viewId: tabId, groupViewId: parentGroupId }];
  }
  const result = [];
  for (const innerId of collectTabsInOrder(inner.root)) {
    result.push(...expandTabNav(innerId, tabId, groupLayouts, seen));
  }
  return result;
}
function flattenTabNavigationOrder(scopeGroup, groupLayouts) {
  const result = [];
  for (const tabId of scopeGroup.tabs) {
    result.push(...expandTabNav(tabId, null, groupLayouts));
  }
  return result;
}
function resolveTabNavCursor(order, activeViewId, groupLayouts, activeGroupViewId) {
  var _a;
  if (order.length === 0) return null;
  const exact = order.find((entry) => entry.viewId === activeViewId);
  if (exact) return exact;
  const groupContext = activeGroupViewId && (activeGroupViewId.startsWith(GROUP_VIEW_PREFIX) || groupLayouts[activeGroupViewId]) ? activeGroupViewId : activeViewId.startsWith(GROUP_VIEW_PREFIX) || groupLayouts[activeViewId] ? activeViewId : null;
  if (groupContext) {
    const match = order.find((entry) => entry.groupViewId === groupContext);
    if (match) return match;
  }
  for (const [groupId, inner] of Object.entries(groupLayouts)) {
    if (!(inner == null ? void 0 : inner.root) || !findTabGroupForViewId(inner.root, activeViewId)) continue;
    const groupViewId = groupId.startsWith(GROUP_VIEW_PREFIX) ? groupId : `${GROUP_VIEW_PREFIX}${groupId}`;
    const match = order.find(
      (entry) => (entry.groupViewId === groupViewId || entry.groupViewId === groupId) && entry.viewId === activeViewId
    );
    if (match) return match;
  }
  return (_a = order[0]) != null ? _a : null;
}
function selectAdjacentTabDrillingGroups(config, activeViewId, delta, groupLayouts, options) {
  if (!config.root) return null;
  const scopeGroup = resolveOuterScopeGroup(
    config,
    activeViewId,
    groupLayouts,
    options == null ? void 0 : options.activeGroupViewId
  );
  if (!scopeGroup) return null;
  const order = flattenTabNavigationOrder(scopeGroup, groupLayouts);
  if (order.length <= 1) return null;
  const cursor = resolveTabNavCursor(order, activeViewId, groupLayouts, options == null ? void 0 : options.activeGroupViewId);
  if (!cursor) return null;
  const index = order.indexOf(cursor);
  if (index < 0) return null;
  const nextLeaf = order[(index + delta + order.length) % order.length];
  if (!nextLeaf) return null;
  const nextConfig = cloneConfig(config);
  if (!nextConfig.root) return null;
  const groupUpdates = {};
  let current = nextLeaf.viewId;
  const visited = /* @__PURE__ */ new Set();
  while (current && !visited.has(current)) {
    visited.add(current);
    let foundInGroup = false;
    for (const [gid, glayout] of Object.entries(groupLayouts)) {
      if ((glayout == null ? void 0 : glayout.root) && findTabGroupForViewId(glayout.root, current)) {
        const isPrefixed = gid.startsWith(GROUP_VIEW_PREFIX);
        const plainGid = isPrefixed ? gid.slice(GROUP_VIEW_PREFIX.length) : gid;
        const inner = groupUpdates[plainGid] ? cloneConfig(groupUpdates[plainGid]) : cloneConfig(glayout);
        if (inner.root) {
          const tg = findTabGroupForViewId(inner.root, current);
          if (tg) {
            tg.activeTabIndex = tg.tabs.indexOf(current);
          }
          if (inner.maximizedView) inner.maximizedView = current;
          groupUpdates[plainGid] = inner;
          if (isPrefixed) groupUpdates[gid] = inner;
        }
        current = gid;
        foundInGroup = true;
        break;
      }
    }
    if (!foundInGroup) {
      const tg = findTabGroupForViewId(nextConfig.root, current);
      if (tg) {
        tg.activeTabIndex = tg.tabs.indexOf(current);
      }
      if (nextConfig.maximizedView) nextConfig.maximizedView = current;
      break;
    }
  }
  return {
    config: nextConfig,
    groupUpdates,
    focusViewId: nextLeaf.viewId,
    focusGroupViewId: nextLeaf.groupViewId
  };
}
function moveActiveTabInLayout(config, activeTabId, delta) {
  const next = cloneConfig(config);
  if (!next.root) return config;
  const group = findTabGroupForViewId(next.root, activeTabId);
  if (!group || group.tabs.length <= 1) return config;
  const index = group.tabs.indexOf(activeTabId);
  if (index < 0) return config;
  const targetIndex = index + delta;
  if (targetIndex < 0 || targetIndex >= group.tabs.length) return config;
  const tabs = [...group.tabs];
  [tabs[index], tabs[targetIndex]] = [tabs[targetIndex], tabs[index]];
  group.tabs = asTabIds(tabs);
  group.activeTabIndex = targetIndex;
  return next;
}
function insertViewAfterInLayout(config, anchorViewId, newViewId) {
  const next = cloneConfig(config);
  if (!next.root) return config;
  const group = findTabGroupForViewId(next.root, anchorViewId);
  if (!group) return config;
  const index = group.tabs.indexOf(anchorViewId);
  if (index < 0) return config;
  const tabs = [...group.tabs];
  tabs.splice(index + 1, 0, newViewId);
  group.tabs = asTabIds(tabs);
  group.activeTabIndex = index + 1;
  return next;
}
function wrapViewInGroupInLayout(config, viewId, groupViewId) {
  if (!config.root) return null;
  const next = cloneConfig(config);
  if (!next.root) return null;
  const group = findTabGroupForViewId(next.root, viewId);
  if (!group) return null;
  const index = group.tabs.indexOf(viewId);
  if (index < 0) return null;
  const tabs = [...group.tabs];
  tabs[index] = groupViewId;
  group.tabs = asTabIds(tabs);
  group.activeTabIndex = index;
  if (next.maximizedView === viewId) next.maximizedView = groupViewId;
  return next;
}
function removeViewFromLayout(config, viewId) {
  const next = cloneConfig(config);
  if (!next.root) return config;
  const group = findTabGroupForViewId(next.root, viewId);
  if (!group) return config;
  const index = group.tabs.indexOf(viewId);
  if (index === -1) return config;
  group.tabs = asTabIds(group.tabs.filter((_, i) => i !== index));
  if (group.tabs.length === 0) {
    simplifyTabGroup(group, buildNodeParentMap(next.root), next);
  } else if (group.activeTabIndex >= group.tabs.length) {
    group.activeTabIndex = group.tabs.length - 1;
  }
  if (next.maximizedView === viewId) delete next.maximizedView;
  return next;
}
function addPaneToLayout(config, activeTabId, newViewId) {
  var _a;
  const next = cloneConfig(config);
  if (!next.root) {
    return { root: { tabs: [newViewId], activeTabIndex: 0 } };
  }
  const anchor = (_a = activeTabId ? findTabGroupForViewId(next.root, activeTabId) : null) != null ? _a : findFirstTabGroup(next.root);
  if (!anchor) return next;
  anchor.tabs = asTabIds([...anchor.tabs, newViewId]);
  anchor.activeTabIndex = anchor.tabs.length - 1;
  if (anchor.tabs.length > 1 && anchor.grouped === false) delete anchor.grouped;
  return next;
}
var PANE_KEYBOARD_NUDGE_STEP = 0.05;
function resolveLayoutScopeForView(outer, viewId, getGroupLayout, activeGroupViewId) {
  if (!outer.root) return null;
  if (findTabGroupForViewId(outer.root, viewId)) {
    return { layout: outer, groupId: null };
  }
  const candidates = [];
  if (activeGroupViewId) {
    candidates.push(activeGroupViewId);
    const plain = activeGroupViewId.replace(/^group:/, "");
    candidates.push(plain, `group:${plain}`);
  }
  for (const gid of candidates) {
    const inner = getGroupLayout == null ? void 0 : getGroupLayout(gid);
    if ((inner == null ? void 0 : inner.root) && findTabGroupForViewId(inner.root, viewId)) {
      return { layout: inner, groupId: gid };
    }
  }
  return null;
}
function edgeTabGroupInSubtree(root, direction) {
  if (nodeConfigType(root) === "tabGroup") return root;
  const split = root;
  const isDirectionLeftOrUp = direction === "left" || direction === "up";
  const index = isDirectionLeftOrUp ? split.views.length - 1 : 0;
  return edgeTabGroupInSubtree(split.views[index], direction);
}
function findAdjacentPaneTabGroup(tabGroup, direction, nodeParentMap) {
  const directionAxis = splitAxis(direction);
  const isDirectionLeftOrUp = direction === "left" || direction === "up";
  const walk = (child) => {
    const parentData = nodeParentMap.get(child);
    if (!parentData) return null;
    if (parentData.parent.direction !== directionAxis) {
      return walk(parentData.parent);
    }
    const targetIndex = parentData.index + (isDirectionLeftOrUp ? -1 : 1);
    if (targetIndex < 0 || targetIndex >= parentData.parent.views.length) {
      return walk(parentData.parent);
    }
    return edgeTabGroupInSubtree(parentData.parent.views[targetIndex], direction);
  };
  const dest = walk(tabGroup);
  if (!dest || dest === tabGroup) return null;
  return dest;
}
function focusAdjacentPaneInLayout(config, activeTabId, direction) {
  var _a, _b, _c;
  if (!config.root || config.maximizedView && ((_a = config.maximizeMode) != null ? _a : "tab") === "tab")
    return null;
  const tabGroup = findTabGroupForViewId(config.root, activeTabId);
  if (!tabGroup) return null;
  const nodeParentMap = buildNodeParentMap(config.root);
  const dest = findAdjacentPaneTabGroup(tabGroup, direction, nodeParentMap);
  if (!dest) return null;
  return (_c = (_b = dest.tabs[dest.activeTabIndex]) != null ? _b : dest.tabs[0]) != null ? _c : null;
}
function moveSplitPoint(split, index, ratio, options = {}) {
  var _a, _b;
  const { minWidthRatio, minHeightRatio } = resolveOptions(options);
  const minRatio = split.direction === "horizontal" ? minWidthRatio : minHeightRatio;
  const min = ((_a = split.splitPoints[index - 1]) != null ? _a : 0) + minRatio;
  const max = ((_b = split.splitPoints[index + 1]) != null ? _b : 1) - minRatio;
  const clamped = Number(Math.min(Math.max(ratio, min), max).toFixed(4));
  if (clamped !== split.splitPoints[index]) split.splitPoints[index] = clamped;
}
function nudgePaneInSplit(split, paneIndex, delta, options) {
  const grow = delta > 0;
  const step = Math.abs(delta);
  if (paneIndex < split.views.length - 1) {
    const i = paneIndex;
    const current = split.splitPoints[i];
    moveSplitPoint(split, i, current + (grow ? step : -step), options);
    return true;
  }
  if (paneIndex > 0) {
    const i = paneIndex - 1;
    const current = split.splitPoints[i];
    moveSplitPoint(split, i, current + (grow ? -step : step), options);
    return true;
  }
  return false;
}
function nudgeActivePaneSizeInLayout(config, activeTabId, axis, delta, options = {}) {
  var _a;
  if (!config.root || config.maximizedView && ((_a = config.maximizeMode) != null ? _a : "tab") === "tab" || delta === 0)
    return null;
  const tabGroup = findTabGroupForViewId(config.root, activeTabId);
  if (!tabGroup) return null;
  const next = cloneConfig(config);
  const clonedGroup = findTabGroupForViewId(next.root, activeTabId);
  if (!clonedGroup) return null;
  const nodeParentMap = buildNodeParentMap(next.root);
  let child = clonedGroup;
  while (true) {
    const parentData = nodeParentMap.get(child);
    if (!parentData) return null;
    if (parentData.parent.direction === axis) {
      const split = parentData.parent;
      if (!nudgePaneInSplit(split, parentData.index, delta, options)) return null;
      if (next.root) repairSplitPoints(next.root, options);
      return next;
    }
    child = parentData.parent;
  }
}
function createLayoutHandle(deps) {
  const options = {
    maxDepth: deps.maxDepth,
    minWidthRatio: deps.minWidthRatio,
    minHeightRatio: deps.minHeightRatio
  };
  const applySplit = (direction) => {
    var _a, _b, _c, _d;
    const id = deps.getActiveTabId();
    if (!id) return;
    const newViewId = (_b = (_a = deps.createPane) == null ? void 0 : _a.call(deps)) != null ? _b : null;
    if (!newViewId) return;
    const result = splitNewPaneInLayout(deps.getConfig(), id, direction, newViewId, options);
    if (!result.newViewId || result.config === deps.getConfig()) return;
    (_c = deps.setActiveTabId) == null ? void 0 : _c.call(deps, result.newViewId);
    deps.setConfig(result.config);
    (_d = deps.focusView) == null ? void 0 : _d.call(deps, result.newViewId);
  };
  const groupingTarget = () => {
    var _a, _b, _c, _d;
    const viewId = deps.getActiveTabId();
    if (!viewId) return null;
    const scope = resolveLayoutScopeForView(
      deps.getConfig(),
      viewId,
      deps.getGroupLayout,
      (_b = (_a = deps.getActiveGroupViewId) == null ? void 0 : _a.call(deps)) != null ? _b : null
    );
    if (!(scope == null ? void 0 : scope.layout.root)) return null;
    const layout = cloneConfig(scope.layout);
    if (layout.root) ensureTabGroupIds(layout.root, scope.layout.root);
    const pane = findTabGroupForViewId(layout.root, viewId);
    if (!(pane == null ? void 0 : pane.id)) return null;
    const size = (_d = (_c = deps.getPaneSize) == null ? void 0 : _c.call(deps, pane.id)) != null ? _d : { width: 1024, height: 620 };
    return { viewId, groupId: scope.groupId, layout, paneId: pane.id, size };
  };
  return {
    getActivePaneTabId: () => deps.getActiveTabId(),
    closeActiveTab() {
      const id = deps.getActiveTabId();
      if (id) deps.closeTab(id);
    },
    splitActivePane(direction) {
      applySplit(direction);
    },
    splitActivePaneFibonacci() {
      var _a, _b, _c, _d;
      const id = deps.getActiveTabId();
      if (!id) return;
      const newViewId = (_b = (_a = deps.createPane) == null ? void 0 : _a.call(deps)) != null ? _b : null;
      if (!newViewId) return;
      const result = splitFibonacciNewPaneInLayout(deps.getConfig(), id, newViewId, options);
      if (!result.newViewId || result.config === deps.getConfig()) return;
      (_c = deps.setActiveTabId) == null ? void 0 : _c.call(deps, result.newViewId);
      deps.setConfig(result.config);
      (_d = deps.focusView) == null ? void 0 : _d.call(deps, result.newViewId);
    },
    frameActive() {
      const id = deps.getActiveTabId();
      if (id) deps.setConfig(toggleMaximizedView(deps.getConfig(), id, "pane"));
    },
    selectAdjacentTab(delta) {
      var _a, _b, _c, _d, _e;
      const id = deps.getActiveTabId();
      if (!id) return;
      const config = deps.getConfig();
      if (deps.getGroupLayout && deps.setGroupLayout) {
        const groupLayouts = {};
        for (const tabId of collectTabViewIds(config)) {
          const isPrefixed = tabId.startsWith(GROUP_VIEW_PREFIX);
          const groupId = isPrefixed ? tabId.slice(GROUP_VIEW_PREFIX.length) : tabId;
          const layout = (_a = deps.getGroupLayout(groupId)) != null ? _a : deps.getGroupLayout(tabId);
          if (layout) {
            groupLayouts[groupId] = layout;
            groupLayouts[tabId] = layout;
          }
        }
        const result = selectAdjacentTabDrillingGroups(config, id, delta, groupLayouts, {
          activeGroupViewId: (_c = (_b = deps.getActiveGroupViewId) == null ? void 0 : _b.call(deps)) != null ? _c : null
        });
        if (result) {
          deps.setConfig(result.config);
          for (const [groupId, layout] of Object.entries(result.groupUpdates)) {
            deps.setGroupLayout(groupId, layout);
          }
          (_d = deps.setActiveTabId) == null ? void 0 : _d.call(deps, result.focusViewId);
          (_e = deps.focusView) == null ? void 0 : _e.call(deps, result.focusViewId);
          return;
        }
      }
      const next = selectAdjacentTabInLayout(config, id, delta);
      if (next !== config) deps.setConfig(next);
    },
    moveActiveTab(delta) {
      const id = deps.getActiveTabId();
      if (!id) return;
      const next = moveActiveTabInLayout(deps.getConfig(), id, delta);
      if (next !== deps.getConfig()) deps.setConfig(next);
    },
    appendActivePane() {
      var _a, _b, _c, _d;
      const id = deps.getActiveTabId();
      const newViewId = (_b = (_a = deps.createPane) == null ? void 0 : _a.call(deps)) != null ? _b : null;
      if (!newViewId) return;
      const next = addPaneToLayout(deps.getConfig(), id, newViewId);
      if (next === deps.getConfig()) return;
      (_c = deps.setActiveTabId) == null ? void 0 : _c.call(deps, newViewId);
      deps.setConfig(next);
      (_d = deps.focusView) == null ? void 0 : _d.call(deps, newViewId);
    },
    toggleActivePaneGroup() {
      const target = groupingTarget();
      if (!target) return;
      const next = togglePaneGrouping(target.layout, target.paneId, {
        paneWidth: target.size.width,
        paneHeight: target.size.height
      });
      if (!next) return;
      if (target.groupId && deps.setGroupLayout) deps.setGroupLayout(target.groupId, next);
      else deps.setConfig(next);
    },
    leaveActivePaneGroup() {
      var _a, _b;
      const target = groupingTarget();
      if (!target) return;
      const next = leavePaneGroup(target.layout, target.paneId, {
        paneWidth: target.size.width,
        paneHeight: target.size.height
      });
      if (!next) return;
      if (target.groupId && deps.setGroupLayout) deps.setGroupLayout(target.groupId, next);
      else deps.setConfig(next);
      (_a = deps.setActiveTabId) == null ? void 0 : _a.call(deps, target.viewId);
      (_b = deps.focusView) == null ? void 0 : _b.call(deps, target.viewId);
    },
    focusActiveTab() {
      var _a;
      const id = deps.getActiveTabId();
      if (id) (_a = deps.focusView) == null ? void 0 : _a.call(deps, id);
    },
    focusAdjacentPane(direction) {
      var _a, _b, _c, _d;
      const id = deps.getActiveTabId();
      if (!id) return;
      const scope = resolveLayoutScopeForView(
        deps.getConfig(),
        id,
        deps.getGroupLayout,
        (_b = (_a = deps.getActiveGroupViewId) == null ? void 0 : _a.call(deps)) != null ? _b : null
      );
      if (!scope) return;
      const focusId = focusAdjacentPaneInLayout(scope.layout, id, direction);
      if (!focusId) return;
      (_c = deps.setActiveTabId) == null ? void 0 : _c.call(deps, focusId);
      (_d = deps.focusView) == null ? void 0 : _d.call(deps, focusId);
    },
    nudgeActivePaneSize(axis, delta) {
      var _a, _b;
      const id = deps.getActiveTabId();
      if (!id) return;
      const scope = resolveLayoutScopeForView(
        deps.getConfig(),
        id,
        deps.getGroupLayout,
        (_b = (_a = deps.getActiveGroupViewId) == null ? void 0 : _a.call(deps)) != null ? _b : null
      );
      if (!scope) return;
      const options2 = {
        maxDepth: deps.maxDepth,
        minWidthRatio: deps.minWidthRatio,
        minHeightRatio: deps.minHeightRatio
      };
      const next = nudgeActivePaneSizeInLayout(scope.layout, id, axis, delta, options2);
      if (!next || next === scope.layout) return;
      if (scope.groupId && deps.setGroupLayout) {
        deps.setGroupLayout(scope.groupId, next);
      } else {
        deps.setConfig(next);
      }
    }
  };
}

// src/lib/core/dropHover.ts
function computeTabInsertSlot(pointX, stripRect, tabRects, fallbackSlotX) {
  let tabIndex = tabRects.length;
  let slotX = fallbackSlotX;
  if (tabRects.length > 0) {
    for (let i = 0; i < tabRects.length; i++) {
      const tr = tabRects[i];
      if (pointX < tr.x + tr.w * 0.5) {
        tabIndex = i;
        slotX = tr.x - 2;
        break;
      }
    }
    if (tabIndex === tabRects.length) {
      const lastR = tabRects[tabRects.length - 1];
      slotX = lastR.x + lastR.w + 1;
    }
  }
  const clampedX = Math.max(stripRect.x, Math.min(stripRect.x + stripRect.w - 3, slotX));
  return {
    tabIndex,
    ghostRect: {
      x: clampedX,
      y: stripRect.y,
      w: 3,
      h: Math.max(16, stripRect.h)
    }
  };
}
function computeDropHover(input) {
  const borderWidth = input.borderWidth !== void 0 ? input.borderWidth : 1;
  const rawTabBar = input.tabBarHeight;
  const hit = hitTestLayout(input.panes, input.point, {
    panePadding: input.panePadding,
    borderWidth,
    tabBarHeight: (pane2) => {
      const base = typeof rawTabBar === "function" ? rawTabBar(pane2) : rawTabBar;
      return isPaneGrouped(pane2.config) ? base : 0;
    },
    toolbarHeight: input.toolbarHeight,
    toolbarSide: input.toolbarSide
  });
  if (!hit) return null;
  const pane = hit.pane;
  if (pane.config.locked) return null;
  if (hit.kind === "toolbar") return null;
  if (hit.kind === "tabbar") {
    const measurement = input.measureTabStrip ? input.measureTabStrip(pane) : null;
    if (!measurement) return null;
    const fallbackSlotX = pane.x + borderWidth + input.panePadding;
    const slot = computeTabInsertSlot(
      input.point.x,
      measurement.stripRect,
      measurement.tabRects,
      fallbackSlotX
    );
    return {
      pane,
      kind: "tabbar",
      tabIndex: slot.tabIndex,
      ghostRect: slot.ghostRect,
      blocked: false
    };
  }
  let kind = hit.kind === "toolbar" ? "center" : hit.kind;
  let side = hit.kind === "edge" ? hit.side : void 0;
  if (kind === "center" && !isPaneGrouped(pane.config)) {
    kind = "edge";
    side = nearestPaneSide(pane, input.point);
  }
  if (kind === "edge") {
    if (!side) return null;
    if (pane.config === input.sourceTabGroup && (input.dragMode === "group" || input.sourceTabGroup.tabs.length <= input.dragTabCount)) {
      return null;
    }
    const depthAllowed = input.canDropSide(pane.config, side);
    const sizeAllowed = canSplitRect(pane, side, {
      gap: input.gap,
      minPaneW: input.minPaneW,
      minPaneH: input.minPaneH
    });
    const blocked = !sizeAllowed || !depthAllowed;
    let ghostRect;
    if (side === "left") ghostRect = { x: pane.x, y: pane.y, w: pane.w * 0.5, h: pane.h };
    else if (side === "right")
      ghostRect = { x: pane.x + pane.w * 0.5, y: pane.y, w: pane.w * 0.5, h: pane.h };
    else if (side === "top") ghostRect = { x: pane.x, y: pane.y, w: pane.w, h: pane.h * 0.5 };
    else ghostRect = { x: pane.x, y: pane.y + pane.h * 0.5, w: pane.w, h: pane.h * 0.5 };
    return { pane, kind: "edge", side, ghostRect, blocked };
  }
  if (pane.config === input.sourceTabGroup) return null;
  return {
    pane,
    kind: "center",
    ghostRect: { x: pane.x, y: pane.y, w: pane.w, h: pane.h },
    blocked: false
  };
}
function commitDropHover(input) {
  const hover = input.hover;
  if (!input.config.root || input.tabIds.length === 0) {
    return { committed: false, blocked: false, samePaneReorder: false, activeViewId: null };
  }
  if (hover.blocked) {
    return { committed: false, blocked: true, samePaneReorder: false, activeViewId: null };
  }
  const source = input.source;
  const dest = hover.pane.config;
  const tabIds = [...input.tabIds];
  const activeIdxInMoved = Math.max(0, tabIds.indexOf(input.activeTabId));
  if (hover.kind === "tabbar" && source === dest) {
    const rawInsert = hover.tabIndex !== void 0 ? hover.tabIndex : dest.tabs.length;
    let removedCountBefore = 0;
    for (let i = 0; i < tabIds.length; i++) {
      const idx = dest.tabs.indexOf(tabIds[i]);
      if (idx !== -1 && idx < rawInsert) removedCountBefore++;
    }
    for (let i = dest.tabs.length - 1; i >= 0; i--) {
      if (tabIds.indexOf(dest.tabs[i]) !== -1) dest.tabs.splice(i, 1);
    }
    const insertAt = Math.min(Math.max(0, rawInsert - removedCountBefore), dest.tabs.length);
    dest.tabs.splice(insertAt, 0, ...tabIds);
    dest.activeTabIndex = insertAt + activeIdxInMoved;
    return {
      committed: true,
      blocked: false,
      samePaneReorder: true,
      activeViewId: tabIds[activeIdxInMoved]
    };
  }
  const nodeParentMap = buildNodeParentMap(input.config.root);
  if (hover.kind === "tabbar" || hover.kind === "center") {
    for (let i = source.tabs.length - 1; i >= 0; i--) {
      if (tabIds.indexOf(source.tabs[i]) !== -1) source.tabs.splice(i, 1);
    }
    if (source.tabs.length > 0) {
      source.activeTabIndex = Math.min(source.activeTabIndex, source.tabs.length - 1);
    } else {
      simplifyTabGroup(source, nodeParentMap, input.config);
    }
    groupPaneIfNeeded(dest);
    const targetIdx = hover.kind === "tabbar" ? hover.tabIndex !== void 0 ? hover.tabIndex : dest.tabs.length : dest.tabs.length;
    const insertAt = Math.min(Math.max(0, targetIdx), dest.tabs.length);
    dest.tabs.splice(insertAt, 0, ...tabIds);
    dest.activeTabIndex = insertAt + activeIdxInMoved;
    ensureTabGroupIds(input.config.root);
    return {
      committed: true,
      blocked: false,
      samePaneReorder: false,
      activeViewId: tabIds[activeIdxInMoved]
    };
  }
  if (hover.kind === "edge" && hover.side) {
    const side = hover.side;
    const splitDirection = side === "left" || side === "right" ? "horizontal" : "vertical";
    const isAfter = side === "right" || side === "bottom";
    const movedGroup = { tabs: tabIds, activeTabIndex: activeIdxInMoved };
    for (let i = source.tabs.length - 1; i >= 0; i--) {
      if (tabIds.indexOf(source.tabs[i]) !== -1) source.tabs.splice(i, 1);
    }
    if (source.tabs.length > 0) {
      source.activeTabIndex = Math.min(source.activeTabIndex, source.tabs.length - 1);
    } else {
      simplifyTabGroup(source, nodeParentMap, input.config);
    }
    if (source.tabs.length > 1) groupPaneIfNeeded(source);
    const updatedParentMap = input.config.root ? buildNodeParentMap(input.config.root) : /* @__PURE__ */ new Map();
    const parent = updatedParentMap.get(dest);
    if (parent) {
      if (parent.parent.direction === splitDirection) {
        const insertIndex = parent.index + (isAfter ? 1 : 0);
        parent.parent.views.splice(insertIndex, 0, movedGroup);
        parent.parent.splitPoints.splice(parent.index, 0, paneMidpoint2(parent));
      } else {
        parent.parent.views[parent.index] = {
          direction: splitDirection,
          views: isAfter ? [dest, movedGroup] : [movedGroup, dest],
          splitPoints: [0.5]
        };
      }
    } else {
      input.config.root = {
        direction: splitDirection,
        views: isAfter ? [dest, movedGroup] : [movedGroup, dest],
        splitPoints: [0.5]
      };
    }
    ensureTabGroupIds(input.config.root);
    return {
      committed: true,
      blocked: false,
      samePaneReorder: false,
      activeViewId: input.activeTabId
    };
  }
  return { committed: false, blocked: false, samePaneReorder: false, activeViewId: null };
}

// src/lib/core/resize.ts
function roundSplitRatio(ratio) {
  return Number(ratio.toFixed(4));
}
function clampSplitRatio(ratio, min, max) {
  return roundSplitRatio(Math.min(Math.max(ratio, min), max));
}
function splitBoundsForIndex(split, index, minWidthRatio = DEFAULT_MIN_WIDTH_RATIO, minHeightRatio = DEFAULT_MIN_HEIGHT_RATIO) {
  var _a, _b;
  const minRatio = split.direction === "horizontal" ? minWidthRatio : minHeightRatio;
  const min = ((_a = split.splitPoints[index - 1]) != null ? _a : 0) + minRatio;
  const max = ((_b = split.splitPoints[index + 1]) != null ? _b : 1) - minRatio;
  return { min, max };
}
function pointerToSplitRatio(resizer, posInStage, gap) {
  const isHoriz = resizer.direction === "horizontal";
  const n = resizer.split.views.length;
  const total = isHoriz ? resizer.splitRect.w : resizer.splitRect.h;
  const avail = Math.max(1, total - gap * (n - 1));
  const posInSplit = posInStage - (isHoriz ? resizer.splitRect.x : resizer.splitRect.y);
  const raw = (posInSplit - resizer.index * gap - gap / 2) / avail;
  return clampSplitRatio(raw, resizer.minRatio, resizer.maxRatio);
}
function equalizeSplitRatio(resizer) {
  var _a, _b;
  const midpoint = (((_a = resizer.split.splitPoints[resizer.index - 1]) != null ? _a : 0) + ((_b = resizer.split.splitPoints[resizer.index + 1]) != null ? _b : 1)) / 2;
  return clampSplitRatio(midpoint, resizer.minRatio, resizer.maxRatio);
}
function nudgeSplitRatio(resizer, delta) {
  const current = resizer.split.splitPoints[resizer.index];
  return clampSplitRatio(current + delta, resizer.minRatio, resizer.maxRatio);
}
function applySplitRatio(split, index, ratio, bounds) {
  const clamped = clampSplitRatio(ratio, bounds.min, bounds.max);
  const changed = clamped !== split.splitPoints[index];
  if (changed) split.splitPoints[index] = clamped;
  return { ratio: clamped, changed };
}

// src/lib/core/contract.ts
var CONTRACT_VERSION = 1;
var LAYOUT_TOKENS = {
  /** Outer padding of a layout stage and inner padding of a pane card (px). */
  pad: 6,
  /** Radius of a tab, content well, and the base layer (px). */
  radius: 4,
  /** Radius of a pane card: radius + pad. */
  radiusLayer2: 10,
  /** Radius of the workspace card: radius + 2 * pad. */
  radiusLayer1: 16,
  /** Hairline border width on cards (px). */
  borderWidth: 1,
  /** Gap between tabs / mini-card controls (px). */
  tabGap: 4,
  /** Height of a tab / mini-card button (px). */
  tabH: 28,
  /** Max width of a tab before ellipsis (px). */
  tabMaxWidth: 168,
  /** Width of the overflow fade mask at one edge (px). */
  tabFadeSize: 58,
  /** Close button box inside a tab (px). */
  closeSize: 16,
  /** Chrome icon box (px) and stroke width. */
  iconSize: 12,
  iconStroke: 2,
  /** Minimum leaf pane size in an outer layout (px). */
  minPaneW: 180,
  minPaneH: 120,
  /** Minimum leaf pane size inside a nested group (px). */
  groupMinW: 140,
  groupMinH: 96,
  /** Minimum ratio floor for a split point. */
  minRatio: 0.1,
  /** Pointer travel before a tab/group drag begins (px). */
  dragThreshold: 4,
  /** Resizer hit thickness used by the shared core (mock spans gap + 2*4 = 14px). */
  resizerHitSize: 12,
  /** Drop edge band ratio over the content rect. */
  dropEdgeRatio: 0.25,
  /** Vertical wheel accumulator throttle for tab switching (ms). */
  wheelThrottleMs: 95
};
var DEFAULT_APP_SETTINGS = {
  reflowMode: "clip",
  easingMode: "expo",
  springResponse: 0.4,
  springDamping: 1,
  tabEasingMode: "snappy",
  tabDurMs: 170,
  slowMo: false,
  fadeOffsetMode: "old",
  collapseInactiveTabs: true,
  blurPx: 40,
  scrimPct: 0,
  backdrop: "mountain",
  material: "glass",
  rim: "lit"
};
var MOTION_TOKENS = {
  /** Spatial reflow duration (ms). */
  layoutDurationMs: LAYOUT_DURATION_MS,
  /** Local tab motion duration (ms). */
  tabDurationMs: TAB_DURATION_MS,
  /** Retiring pane ghost fade duration (ms). */
  retireDurationMs: RETIRE_DURATION_MS,
  /** Closing tab clone duration (ms): round(tabDuration * 0.8). */
  tabExitDurationMs: TAB_EXIT_DURATION_MS,
  /** Min sibling shift before tab FLIP animates (px). */
  tabFlipThresholdPx: TAB_FLIP_THRESHOLD_PX,
  /** Cleanup grace after fallback timers (ms). */
  ghostCleanupGraceMs: GHOST_CLEANUP_GRACE_MS,
  /** Blocked-action shake translate duration (ms, mock reference: sin(t·π·6)·6·(1−t)). */
  shakeTranslateMs: 280,
  /** Danger ring hold on a blocked pane (ms). */
  shakeRingMs: 360,
  /** Core cleanup budget for shake/error state (ms). */
  shakeBudgetMs: SHAKE_DURATION_MS,
  /** Shake amplitude (px, peak). */
  shakeAmplitudePx: 6,
  /** Drop ghost exponential smoothing speed (1/s). */
  ghostLerpSpeed: GHOST_LERP_SPEED,
  /** Retiring pane ghost end scale. */
  retireEndScale: 0.96,
  /** Closing tab clone end scale. */
  tabExitEndScale: 0.86,
  /** Entering tab start scale and offset (px). */
  tabEnterStartScale: 0.88,
  tabEnterOffsetXPx: -6,
  /** Easing control points. */
  easeLayout: [0.16, 1, 0.3, 1],
  easeTab: [0.2, 0, 0, 1],
  /** Spring presets as response (s) / damping ratio. */
  springLayout: { response: 0.26, damping: 1 },
  springTab: { response: 0.17, damping: 1 },
  springRubber: { response: 0.32, damping: 0.78 }
};
var LAYER_STACK = [
  {
    id: "L0.root",
    z: 0,
    pointerEvents: "auto",
    children: ["StatusBar", "WorkspaceCard"],
    notes: "Full-bleed darkest surface, no radius, no border. Carries root chrome."
  },
  {
    id: "L1.workspace",
    z: 1,
    pointerEvents: "children",
    children: ["LayoutStage", "PinOverlay"],
    notes: "Rounded workspace card (radius 16, border 1) holding the active desk stage."
  },
  {
    id: "L2.pane",
    z: 2,
    pointerEvents: "auto",
    children: ["PaneCard[border+padding]", "TabBar"],
    notes: "Keyed pane card, radius 10, 1px border, pad 6, gap 6."
  },
  {
    id: "L3.content",
    z: 3,
    pointerEvents: "children",
    children: ["ViewHost"],
    notes: "Content well radius 4, inset 7px from pane edges; ViewHost sits above it."
  },
  {
    id: "view-layer",
    z: 4,
    pointerEvents: "auto",
    children: ["ViewHost", "RetiringGhost"],
    notes: "Flat keyed layer; view hosts survive splits/moves. Ghost is pointer-transparent."
  },
  {
    id: "resizer-layer",
    z: 5,
    pointerEvents: "auto",
    children: ["Resizer"],
    notes: "Gutters are visually silent; resizer hit band owns pointer + dblclick."
  },
  {
    id: "overlay-layer",
    z: 10,
    pointerEvents: "none",
    children: ["DropGhost", "RetiringPaneGhost"],
    notes: "Passing overlays only: shadows and hints allowed here."
  },
  {
    id: "pin-overlay",
    z: 50,
    pointerEvents: "auto",
    children: ["PinScrim", "PinChassis", "PinResizer"],
    notes: "Persistent pinned tab host, modal scrim in modal mode; dock mode reserves width."
  }
];
var ENTITIES = [
  { id: "Surface", layer: "L0.root", states: ["material:solid|glass", "rim:hairline|lit"], geometry: "viewport" },
  { id: "Pane", layer: "L2.pane", states: ["focused", "containsFocus", "shakeError", "clipping"], geometry: "solver PaneRect" },
  { id: "TabGroup", layer: "L2.pane", states: ["locked", "grouped", "activeIsGroup"], geometry: "PaneRect (state container)" },
  { id: "Tab", layer: "L2.pane", states: ["active", "collapsed", "dragSource", "hover", "entering", "exiting"], geometry: "flex row: max 168\xD728, gap 4" },
  { id: "ViewHost", layer: "L3.content", states: ["visible", "focused", "sliding"], geometry: "contentRectForPane" },
  { id: "Resizer", layer: "resizer-layer", states: ["active"], geometry: "gutters \xB14px = 14px mock / 12px core" },
  { id: "RetiringGhost", layer: "overlay-layer", states: ["fading"], geometry: "last pane rect, scale\u21920.96" },
  { id: "DropGhost", layer: "overlay-layer", states: ["tab-slot|split", "blocked"], geometry: "target half / full pane rect" },
  { id: "PinOverlay", layer: "pin-overlay", states: ["open", "modal|dock", "resizingDock"], geometry: "75% centered modal or 380px right dock" }
];
var VISUAL_STATES = {
  "tab.rest": { surface: "transparent", border: "borderSubtle", text: "muted" },
  "tab.hover": { surface: "layer3Hover", border: "borderHover", text: "fg", extra: "close opacity 1" },
  "tab.active": { surface: "pill(tabActiveBg)", border: "transparent", text: "fg", extra: "close opacity 1" },
  "tab.dragSource": { surface: "transparent", border: "accent dashed", text: "muted", extra: "opacity 0.32" },
  "tab.collapsed": { surface: "transparent", border: "borderSubtle", text: "muted", extra: "28\xD728 icon only, close hidden" },
  "pane.rest": { surface: "layer2", border: "borderLayer2", text: "fg", extra: "body backdrop brightness 0.88" },
  "pane.focused": { surface: "layer2", border: "frame 75%", text: "fg" },
  "pane.containsFocus": { surface: "layer2", border: "frame 62%", text: "fg" },
  "pane.shakeError": { surface: "layer2", border: "danger", text: "fg", extra: "danger 1px ring for 360ms, 280ms shake" },
  "resizer.rest": { surface: "transparent", border: "none", text: "n/a", extra: "handle opacity 0" },
  "resizer.active": { surface: "accent", border: "none", text: "n/a", extra: "2\xD728 handle opacity 1" },
  "dropGhost.split": { surface: "accent 16%", border: "accent 1.5px", text: "fg", extra: "overlay shadow" },
  "dropGhost.blocked": { surface: "danger 16%", border: "danger dashed", text: "danger", extra: 'label "min size"' }
};
var TEXT_ROLES = {
  tabTitle: { size: 12, weight: 500, lineHeight: "normal" },
  tabActive: { size: 12, weight: 500 },
  overflowCounter: { size: 11, weight: 600, numeric: "tabular" },
  viewSizeLabel: { size: 13, weight: 500 },
  dropGhostLabel: { size: 11, weight: 600 },
  appBase: { size: 12, weight: 400, family: "ui-sans-serif, system-ui" }
};
function resolveFixtureMotion(motion) {
  if (motion.preset === "instant") {
    return __spreadProps(__spreadValues({}, motion), { reflowMode: "instant", tabDurMs: 0 });
  }
  if (motion.preset === "reduced") {
    return __spreadProps(__spreadValues({}, motion), { reflowMode: "instant", tabDurMs: Math.min(motion.tabDurMs, 80) });
  }
  return __spreadValues({}, motion);
}
function computeFixtureGeometry(fixture, opts = {}) {
  const { w, h } = fixture.viewport;
  const border = opts.borderWidth !== void 0 ? opts.borderWidth : LAYOUT_TOKENS.borderWidth;
  const stage = {
    x: border,
    y: border,
    w: Math.max(0, w - border * 2),
    h: Math.max(0, h - border * 2)
  };
  const solved = computeLayoutRects(fixture.layout.root, {
    width: stage.w,
    height: stage.h
  }, __spreadValues({
    gap: LAYOUT_TOKENS.pad,
    outerPadding: LAYOUT_TOKENS.pad,
    minPaneW: LAYOUT_TOKENS.minPaneW,
    minPaneH: LAYOUT_TOKENS.minPaneH,
    resizerHitSize: LAYOUT_TOKENS.resizerHitSize
  }, opts));
  const panes = solved.paneList.map((p) => ({
    id: p.id,
    path: p.path,
    depth: p.depth,
    x: p.x + stage.x,
    y: p.y + stage.y,
    w: p.w,
    h: p.h
  }));
  const resizers = solved.resizers.map((r) => ({
    id: r.id,
    direction: r.direction,
    ratio: r.ratio,
    x: r.x + stage.x,
    y: r.y + stage.y,
    w: r.w,
    h: r.h
  }));
  const content = solved.paneList.map((p) => {
    const c = contentRectForPane(p, __spreadValues({
      panePadding: LAYOUT_TOKENS.pad,
      borderWidth: LAYOUT_TOKENS.borderWidth,
      tabBarHeight: p.config.grouped === false ? 0 : LAYOUT_TOKENS.tabH,
      headerGap: LAYOUT_TOKENS.pad
    }, opts));
    return { paneId: p.id, x: c.x + stage.x, y: c.y + stage.y, w: c.w, h: c.h };
  });
  return {
    workspaceCard: { x: 0, y: 0, w, h },
    stage,
    panes,
    resizers,
    content
  };
}
export {
  ANIMATION_TREE_PARENTS,
  CONTRACT_VERSION,
  DEFAULT_ANIMATION_TREE,
  DEFAULT_APP_SETTINGS,
  DEFAULT_MIN_HEIGHT_RATIO,
  DEFAULT_MIN_WIDTH_RATIO,
  ENTITIES,
  FIBONACCI_MAJOR_RATIO,
  FIBONACCI_MINOR_RATIO,
  GHOST_CLEANUP_GRACE_MS,
  GHOST_LERP_SPEED,
  GROUP_VIEW_PREFIX,
  LAYER_STACK,
  LAYOUT_DURATION_MS,
  LAYOUT_TOKENS,
  MOTION_TOKENS,
  PANE_KEYBOARD_NUDGE_STEP,
  RETIRE_DURATION_MS,
  SHAKE_DURATION_MS,
  SPRING_LAYOUT,
  SPRING_RUBBER,
  SPRING_TAB,
  TAB_DURATION_MS,
  TAB_EXIT_DURATION_MS,
  TAB_FLIP_THRESHOLD_PX,
  TEXT_ROLES,
  VISUAL_STATES,
  activateTabInLayout,
  addPaneToLayout,
  applySplitRatio,
  areConfigsEquivalent,
  buildNodeParentMap,
  canSplitRect,
  canSplitTabGroup,
  clampSplitRatio,
  cloneConfig,
  collectTabViewIds,
  commitDropHover,
  computeClippedReflowBox,
  computeDropHover,
  computeFixtureGeometry,
  computeLayoutRects,
  computePaneEntryFromRect,
  computeReflowTransform,
  computeShakeOffset,
  computeTabFlipDeltas,
  computeTabInsertSlot,
  contentRectForPane,
  createLayoutHandle,
  createSpringRectState,
  cubicBezier,
  dissolvePaneGroup,
  dropTargetType,
  easeLayout,
  easeOutExpo,
  easeTab,
  ensureTabGroupIds,
  equalizeSplitRatio,
  evaluateSpring,
  fibonacciPaneDirection,
  fibonacciSplitPointForDirection,
  findFirstTabGroup,
  findPaneById,
  findTabGroupForViewId,
  flattenTabNavigationOrder,
  focusAdjacentPaneInLayout,
  getNodeDepth,
  groupPaneIfNeeded,
  hitTestLayout,
  inferPaneEntrySide,
  insertViewAfterInLayout,
  isGroupViewId,
  isMaximizedForView,
  isPaneGrouped,
  layoutPaneRectsChanged,
  leavePaneGroup,
  lerpRect,
  minSpanForNode,
  mirrorActiveTabIndices,
  moveActiveTabInLayout,
  nearestPaneSide,
  nodeConfigType,
  nodeContainsViewId,
  nudgeActivePaneSizeInLayout,
  nudgeSplitRatio,
  paneMidpoint2 as paneMidpoint,
  paneTabBarHeight,
  parseLayoutConfig,
  pointerToSplitRatio,
  primaryActiveTabId,
  programmaticScrollBehavior,
  reflowTransformStyle,
  removeViewFromLayout,
  resolveAnimationLeaf,
  resolveEffectiveMotion,
  resolveFixtureMotion,
  resolveLayoutScopeForView,
  roundSplitRatio,
  selectAdjacentTabDrillingGroups,
  selectAdjacentTabInLayout,
  shouldAnimateLayout,
  shouldAnimateTab,
  simplifyTabGroup,
  splitBoundsForIndex,
  splitFibonacciNewPaneInLayout,
  splitNewPaneInLayout,
  splitViewInLayout,
  springDampingRatio,
  springFromResponse,
  springParamsForCurve,
  stepSpring1D,
  stepSpringRect,
  tabGroupContainsActiveView,
  toGroupId,
  toGroupViewId,
  toggleMaximizedView,
  togglePaneGrouping,
  validateConfig,
  viewsShareTabGroup,
  wrapViewInGroupInLayout
};
