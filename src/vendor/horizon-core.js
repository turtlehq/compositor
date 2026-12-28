// generated, do not edit
// Source: horizon-layout @ 608763a9fd4eec92dda86a12eb41c3512c4dc03d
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

// ../../../../../lab/sandbox/horizon/horizon-layout/src/lib/core/types.ts
var DEFAULT_MIN_WIDTH_RATIO = 0.1;
var DEFAULT_MIN_HEIGHT_RATIO = 0.2;
function dropTargetType(target) {
  return target.side ? "side" : "tab";
}

// ../../../../../lab/sandbox/horizon/horizon-layout/src/lib/core/rectSolver.ts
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
  const contentInsetSide = opts.contentInsetSide !== void 0 ? opts.contentInsetSide : 0;
  const contentInsetBottom = opts.contentInsetBottom !== void 0 ? opts.contentInsetBottom : 0;
  const insetX = borderWidth + panePadding + contentInsetSide;
  const topHeader = tabBarHeight > 0 ? tabBarHeight + headerGap : 0;
  const insetTop = borderWidth + panePadding + topHeader + toolbarHeight;
  const insetBottom = borderWidth + panePadding + contentInsetBottom;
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
  const tabBarHeight = opts.tabBarHeight !== void 0 ? opts.tabBarHeight : 28;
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
  const tabBottom = target.y + borderWidth + panePadding + tabBarHeight;
  if (tabBarHeight > 0 && point.y <= tabBottom) {
    return { kind: "tabbar", paneId: target.id, pane: target };
  }
  const bodyY = tabBarHeight > 0 ? tabBottom : target.y;
  const bodyW = Math.max(1, target.w);
  const bodyH = Math.max(1, target.y + target.h - bodyY);
  const dLeft = (point.x - target.x) / bodyW;
  const dRight = (target.x + target.w - point.x) / bodyW;
  const dTop = (point.y - bodyY) / bodyH;
  const dBottom = (bodyY + bodyH - point.y) / bodyH;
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

// ../../../../../lab/sandbox/horizon/horizon-layout/src/lib/core/motion.ts
var LAYOUT_DURATION_MS = 280;
var TAB_DURATION_MS = 170;
var RETIRE_DURATION_MS = 150;
var TAB_EXIT_DURATION_MS = 136;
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
    style: "slide",
    pointerOnly: true
  },
  tabsIn: {
    style: "popin",
    minRatio: 0.88
  },
  tabsMove: {
    curve: "springTab",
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

// ../../../../../lab/sandbox/horizon/horizon-layout/src/lib/core/utils.ts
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
  const { id, tabs, activeTabIndex, locked } = object;
  if (id !== void 0 && (typeof id !== "string" || id.length === 0))
    throw new Error(`${path}.id: expected a non-empty string`);
  if (!Array.isArray(tabs) || tabs.length < 1)
    throw new Error(`${path}.tabs: expected a non-empty array`);
  if (typeof activeTabIndex !== "number")
    throw new Error(`${path}.activeTabIndex: expected a number`);
  if (locked !== void 0 && typeof locked !== "boolean")
    throw new Error(`${path}.locked: expected a boolean`);
  return __spreadValues(__spreadProps(__spreadValues({}, typeof id === "string" ? { id: parseId(id, `${path}.id`) } : {}), {
    tabs: tabs.map((t, i) => parseId(t, `${path}.tabs[${i}]`)),
    activeTabIndex
  }), typeof locked === "boolean" ? { locked } : {});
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
    return __spreadValues(__spreadProps(__spreadValues({}, tabGroup.id ? { id: tabGroup.id } : {}), {
      tabs: [...tabGroup.tabs],
      activeTabIndex: tabGroup.activeTabIndex
    }), typeof tabGroup.locked === "boolean" ? { locked: tabGroup.locked } : {});
  };
  return __spreadValues(__spreadValues(__spreadValues(__spreadValues({}, config.root ? { root: cloneNodeConfig(config.root) } : {}), config.maximizedView ? { maximizedView: config.maximizedView } : {}), config.maximizeMode ? { maximizeMode: config.maximizeMode } : {}), config.popouts && config.popouts.length > 0 ? { popouts: [...config.popouts] } : {});
}

// ../../../../../lab/sandbox/horizon/horizon-layout/src/lib/core/operations.ts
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
function paneMidpoint(parent) {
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
    parent.parent.splitPoints.splice(parent.index, 0, paneMidpoint(parent));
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
    parent.parent.splitPoints.splice(parent.index, 0, paneMidpoint(parent));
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

// ../../../../../lab/sandbox/horizon/horizon-layout/src/lib/core/dropHover.ts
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
  const hit = hitTestLayout(input.panes, input.point, {
    panePadding: input.panePadding,
    borderWidth,
    tabBarHeight: input.tabBarHeight
  });
  if (!hit) return null;
  const pane = hit.pane;
  if (pane.config.locked) return null;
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
  if (hit.kind === "edge") {
    const side = hit.side;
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
    const updatedParentMap = input.config.root ? buildNodeParentMap(input.config.root) : /* @__PURE__ */ new Map();
    const parent = updatedParentMap.get(dest);
    if (parent) {
      if (parent.parent.direction === splitDirection) {
        const insertIndex = parent.index + (isAfter ? 1 : 0);
        parent.parent.views.splice(insertIndex, 0, movedGroup);
        parent.parent.splitPoints.splice(parent.index, 0, paneMidpoint(parent));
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

// ../../../../../lab/sandbox/horizon/horizon-layout/src/lib/core/resize.ts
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
export {
  ANIMATION_TREE_PARENTS,
  DEFAULT_ANIMATION_TREE,
  DEFAULT_MIN_HEIGHT_RATIO,
  DEFAULT_MIN_WIDTH_RATIO,
  FIBONACCI_MAJOR_RATIO,
  FIBONACCI_MINOR_RATIO,
  GHOST_CLEANUP_GRACE_MS,
  GHOST_LERP_SPEED,
  GROUP_VIEW_PREFIX,
  LAYOUT_DURATION_MS,
  PANE_KEYBOARD_NUDGE_STEP,
  RETIRE_DURATION_MS,
  SHAKE_DURATION_MS,
  SPRING_LAYOUT,
  SPRING_RUBBER,
  SPRING_TAB,
  TAB_DURATION_MS,
  TAB_EXIT_DURATION_MS,
  TAB_FLIP_THRESHOLD_PX,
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
  findTabGroupForViewId,
  flattenTabNavigationOrder,
  focusAdjacentPaneInLayout,
  getNodeDepth,
  hitTestLayout,
  inferPaneEntrySide,
  insertViewAfterInLayout,
  isGroupViewId,
  isMaximizedForView,
  lerpRect,
  minSpanForNode,
  mirrorActiveTabIndices,
  moveActiveTabInLayout,
  nodeConfigType,
  nodeContainsViewId,
  nudgeActivePaneSizeInLayout,
  nudgeSplitRatio,
  paneMidpoint,
  parseLayoutConfig,
  pointerToSplitRatio,
  primaryActiveTabId,
  programmaticScrollBehavior,
  reflowTransformStyle,
  removeViewFromLayout,
  resolveAnimationLeaf,
  resolveEffectiveMotion,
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
  validateConfig,
  viewsShareTabGroup,
  wrapViewInGroupInLayout
};
