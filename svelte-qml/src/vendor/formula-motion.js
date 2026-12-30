// generated, do not edit
// Source: formula-motion @ a7e8272af080862a2fe14bd9a7cc29224d364708
// Command: node scripts/sync-formula-motion.mjs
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

// ../../../../turtle/lab/sandbox/formula-motion/src/horizon/formulas.ts
function buildReflow() {
  const rem = "$sub(1, $clamp($eased, 0, 1))";
  const active = `$gt(${rem}, 0.0005)`;
  return {
    tx: `$if(${active}, $mul($sub($fromX, $toX), ${rem}), 0)`,
    ty: `$if(${active}, $mul($sub($fromY, $toY), ${rem}), 0)`,
    clipRight: `$if(${active}, $max(0, $mul($sub($toW, $fromW), ${rem})), 0)`,
    clipBottom: `$if(${active}, $max(0, $mul($sub($toH, $fromH), ${rem})), 0)`,
    active
  };
}
function buildClippedBox() {
  const rem = "$sub(1, $clamp($eased, 0, 1))";
  const active = `$gt(${rem}, 0.0005)`;
  return {
    x: `$if(${active}, $add($toX, $mul($sub($fromX, $toX), ${rem})), $toX)`,
    y: `$if(${active}, $add($toY, $mul($sub($fromY, $toY), ${rem})), $toY)`,
    w: `$if(${active}, $max(0, $sub($toW, $max(0, $mul($sub($toW, $fromW), ${rem})))), $toW)`,
    h: `$if(${active}, $max(0, $sub($toH, $max(0, $mul($sub($toH, $fromH), ${rem})))), $toH)`,
    active
  };
}
function buildGhost() {
  const dt = "$clamp($dtSec, 0.001, 0.05)";
  const k = `$sub(1, $exp($mul($mul(-1, $speed), ${dt})))`;
  const next = (cur, target) => `$add($${cur}, $mul($sub($${target}, $${cur}), ${k}))`;
  const nx = next("curX", "targetX");
  const ny = next("curY", "targetY");
  const nw = next("curW", "targetW");
  const nh = next("curH", "targetH");
  const settled = `$lt($max($abs($sub(${nx}, $targetX)), $abs($sub(${ny}, $targetY)), $abs($sub(${nw}, $targetW)), $abs($sub(${nh}, $targetH))), $epsilon)`;
  return {
    x: `$if(${settled}, $targetX, ${nx})`,
    y: `$if(${settled}, $targetY, ${ny})`,
    w: `$if(${settled}, $targetW, ${nw})`,
    h: `$if(${settled}, $targetH, ${nh})`,
    settled
  };
}
function buildPanesIn() {
  const r = "$clamp($startRatio, 0.05, 0.95)";
  return {
    x: `$if($eq($side, "right"), $add($toX, $mul($toW, $sub(1, ${r}))), $toX)`,
    y: `$if($eq($side, "bottom"), $add($toY, $mul($toH, $sub(1, ${r}))), $toY)`,
    w: `$if($eq($side, "right"), $mul($toW, ${r}), $if($eq($side, "left"), $mul($toW, ${r}), $toW))`,
    h: `$if($eq($side, "top"), $mul($toH, ${r}), $if($eq($side, "bottom"), $mul($toH, ${r}), $toH))`
  };
}
var HORIZON_MOTION_FORMULAS = {
  curves: {
    easeOutExpo: "$if($gt($t, 0), $if($gte($t, 1), 1, $sub(1, $pow(2, $mul(-10, $t)))), 0)",
    easeLayout: "$bezier($t, 0.16, 1, 0.3, 1)",
    easeTab: "$bezier($t, 0.2, 0, 0, 1)"
  },
  reflow: buildReflow(),
  clippedBox: buildClippedBox(),
  shake: {
    dx: `$if($gt($progress, 0), $if($lt($progress, 1), $mul($sin($mul($progress, 15.707963267948966)), $mul($sub(1, $progress), $amplitude)), 0), 0)`
  },
  ghost: buildGhost(),
  spring: {
    position: "$spring($tSec, $response, $damping)"
  },
  springStep: {
    value: "$springStepValue($current, $velocity, $target, $dtSec, $mass, $stiffness, $damping, $posE, $velE)",
    velocity: "$springStepVelocity($current, $velocity, $target, $dtSec, $mass, $stiffness, $damping, $posE, $velE)",
    settled: "$springStepSettled($current, $velocity, $target, $dtSec, $mass, $stiffness, $damping, $posE, $velE)"
  },
  panesIn: buildPanesIn(),
  tabFlip: {
    delta: "$sub($prevLeft, $nextLeft)",
    include: "$gte($abs($sub($prevLeft, $nextLeft)), $threshold)"
  }
};

// ../../../../turtle/lab/sandbox/formula-motion/src/formula-core/parse.ts
var ParseError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "ParseError";
  }
};
function assertPbCompatSurface(expr) {
  const src = String(expr);
  if (/["']/.test(src)) {
    throw new ParseError("pb-compat: string literals not allowed");
  }
  if (/\bconcat\s*\(/i.test(src)) {
    throw new ParseError("pb-compat: concat() not allowed");
  }
  if (/\$[A-Za-z_]/.test(src)) {
    throw new ParseError("pb-compat: kernel $ refs not allowed");
  }
}
function parseKernelFn(expr) {
  return parseKernelExpr(expr.trim());
}
function parseKernelExpr(trimmed) {
  const fnMatch = trimmed.match(/^(\$[a-zA-Z_]\w*)\(([\s\S]*)\)$/);
  if (fnMatch) {
    const name = fnMatch[1];
    const argsStr = fnMatch[2];
    const args = splitTopLevelArgs(argsStr).map((a) => parseKernelExpr(a.trim()));
    return { kind: "call", name, args };
  }
  if (trimmed.startsWith("$")) {
    const field = trimmed.slice(1);
    return { kind: "field", path: [field], scope: "record" };
  }
  if (trimmed === "true") return { kind: "bool", value: true };
  if (trimmed === "false") return { kind: "bool", value: false };
  if (trimmed === "null") return { kind: "null" };
  const num2 = Number(trimmed);
  if (!isNaN(num2) && trimmed !== "") {
    return { kind: "number", value: num2 };
  }
  if (trimmed.startsWith('"') && trimmed.endsWith('"') || trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return { kind: "string", value: trimmed.slice(1, -1) };
  }
  throw new ParseError(`kernel-fn: cannot parse ${trimmed}`);
}
function splitTopLevelArgs(argsStr) {
  const args = [];
  let depth = 0;
  let current = "";
  for (let i = 0; i < argsStr.length; i++) {
    const char = argsStr[i];
    if (char === "(") depth++;
    else if (char === ")") depth--;
    else if (char === "," && depth === 0) {
      args.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  if (current.trim()) args.push(current);
  return args;
}
function tokenizeInfix(expr, dialect) {
  const src = expr.trim();
  const out = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === "(") {
      out.push({ t: "lp" });
      i++;
      continue;
    }
    if (ch === ")") {
      out.push({ t: "rp" });
      i++;
      continue;
    }
    if ("+-*/".includes(ch)) {
      out.push({ t: "op", v: ch });
      i++;
      continue;
    }
    if (dialect === "cms-brace" && ch === "{") {
      const end = src.indexOf("}", i);
      if (end < 0) throw new ParseError("unclosed {");
      const name = src.slice(i + 1, end).trim();
      if (!name) throw new ParseError("empty field");
      out.push({ t: "field", path: [name], scope: "record" });
      i = end + 1;
      continue;
    }
    if (dialect === "pb-compat" && ch === "@") {
      const m = src.slice(i).match(/^@([A-Za-z_][\w.]*)/);
      if (!m) throw new ParseError("bad @ ref");
      const raw = m[1];
      const path = raw.split(".");
      const scope = path[0] === "request" ? "request" : "record";
      const fieldPath = scope === "request" ? path.slice(1) : path;
      out.push({ t: "field", path: fieldPath, scope });
      i += m[0].length;
      continue;
    }
    const numM = src.slice(i).match(/^(\d+(?:\.\d+)?)/);
    if (numM) {
      out.push({ t: "num", v: Number(numM[1]) });
      i += numM[1].length;
      continue;
    }
    throw new ParseError(`unexpected char at ${i}: ${ch}`);
  }
  return out;
}
function parseInfixTokens(tokens) {
  let pos = 0;
  function parseExpr(minPrec) {
    let left = parsePrimary();
    while (pos < tokens.length) {
      const tok = tokens[pos];
      if (tok.t !== "op") break;
      const prec = tok.v === "+" || tok.v === "-" ? 1 : 2;
      if (prec < minPrec) break;
      pos++;
      const op = tok.v;
      const rightPrec = prec + (op === "*" || op === "/" ? 1 : 0);
      const right = parseExpr(rightPrec);
      left = { kind: "binop", op, left, right };
    }
    return left;
  }
  function parsePrimary() {
    var _a;
    const tok = tokens[pos++];
    if (!tok) throw new ParseError("unexpected end");
    if (tok.t === "num") return { kind: "number", value: tok.v };
    if (tok.t === "field") return { kind: "field", path: tok.path, scope: tok.scope };
    if (tok.t === "lp") {
      const inner = parseExpr(0);
      if (((_a = tokens[pos]) == null ? void 0 : _a.t) !== "rp") throw new ParseError("expected )");
      pos++;
      return inner;
    }
    if (tok.t === "op" && tok.v === "-") {
      return { kind: "unary", op: "-", arg: parsePrimary() };
    }
    throw new ParseError("bad primary");
  }
  const ast = parseExpr(0);
  if (pos < tokens.length) throw new ParseError("trailing tokens");
  return ast;
}
function parse(expr, dialect) {
  if (dialect === "pb-compat") {
    assertPbCompatSurface(expr);
  }
  if (dialect === "kernel-fn") {
    return parseKernelFn(expr);
  }
  const tokens = tokenizeInfix(expr, dialect);
  return parseInfixTokens(tokens);
}

// ../../../../turtle/lab/sandbox/formula-motion/src/formula-core/registry.ts
var builtins = {
  $add: (args) => args.reduce((s, a) => s + Number(a), 0),
  $sub: (args) => Number(args[0]) - Number(args[1]),
  $mul: (args) => args.reduce((p, a) => p * Number(a), 1),
  $div: (args) => Number(args[0]) / Number(args[1]),
  $if: (args) => args[0] ? args[1] : args[2],
  $gt: (args) => Number(args[0]) > Number(args[1]),
  $eq: (args) => args[0] === args[1],
  $round: (args) => {
    var _a;
    const factor = 10 ** Number((_a = args[1]) != null ? _a : 0);
    return Math.round(Number(args[0]) * factor) / factor;
  },
  $concat: (args) => args.map((a) => String(a != null ? a : "")).join("")
};
function callBuiltin(name, argNodes, ctx, evalChild) {
  const fn = builtins[name];
  if (!fn) {
    throw new Error(`Unknown function: ${name}`);
  }
  const args = argNodes.map((n) => evalChild(n));
  return fn(args, ctx, evalChild);
}
var V1_BUILTIN_NAMES = Object.keys(builtins);

// ../../../../turtle/lab/sandbox/formula-motion/src/formula-core/context.ts
function normalizeValue(value) {
  if (value === void 0) {
    return null;
  }
  if (Array.isArray(value) && value.length === 1) {
    return normalizeValue(value[0]);
  }
  return value;
}
function resolveField(ctx, path, scope) {
  let cur = scope === "request" ? ctx.request : ctx.record;
  if (scope === "request" && (cur === void 0 || cur === null)) {
    return null;
  }
  for (const key of path) {
    if (cur === null || cur === void 0 || typeof cur !== "object") {
      return null;
    }
    cur = cur[key];
  }
  return normalizeValue(cur);
}

// ../../../../turtle/lab/sandbox/formula-motion/src/motion/spring.ts
function springFromResponse(responseSec, dampingRatio, mass = 1) {
  const safeResp = Math.max(0.02, responseSec);
  const safeMass = Math.max(0.01, mass);
  const safeZeta = Math.max(0.05, dampingRatio);
  const omega = 2 * Math.PI / safeResp;
  const stiffness = safeMass * omega * omega;
  const damping = 2 * safeZeta * Math.sqrt(stiffness * safeMass);
  return { mass: safeMass, stiffness, damping };
}
var SPRING_LAYOUT = springFromResponse(0.26, 1);
var SPRING_TAB = springFromResponse(0.17, 1);
var SPRING_RUBBER = springFromResponse(0.32, 0.78);
function springParamsForCurve(curve) {
  if (curve === "springTab") return SPRING_TAB;
  if (curve === "springRubber") return SPRING_RUBBER;
  return SPRING_LAYOUT;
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

// ../../../../turtle/lab/sandbox/formula-motion/src/motion/registry.ts
function num(value) {
  return Number(value);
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
function springStepResponse(tSec, responseSec, dampingRatio) {
  if (tSec <= 0) return 0;
  const response = Math.max(0.02, responseSec);
  const zeta = Math.max(0.05, dampingRatio);
  const omega = 2 * Math.PI / response;
  const y0 = -1;
  const v0 = 0;
  if (zeta < 1 - 1e-4) {
    const omegaD = omega * Math.sqrt(1 - zeta * zeta);
    const decay = Math.exp(-zeta * omega * tSec);
    const a = y0;
    const b = (v0 + zeta * omega * y0) / omegaD;
    return 1 + decay * (a * Math.cos(omegaD * tSec) + b * Math.sin(omegaD * tSec));
  }
  if (zeta <= 1 + 1e-4) {
    const decay = Math.exp(-omega * tSec);
    const a = y0;
    const b = v0 + omega * y0;
    return 1 + decay * (a + b * tSec);
  }
  const root = Math.sqrt(zeta * zeta - 1);
  const r1 = -omega * (zeta - root);
  const r2 = -omega * (zeta + root);
  const c1 = (v0 - r2 * y0) / (r1 - r2);
  const c2 = (r1 * y0 - v0) / (r1 - r2);
  return 1 + c1 * Math.exp(r1 * tSec) + c2 * Math.exp(r2 * tSec);
}
var MOTION_REGISTRY_V1 = {
  version: "motion-v1",
  builtins: {
    $lerp: {
      minArgs: 3,
      maxArgs: 3,
      call: ([from, to, t]) => num(from) + (num(to) - num(from)) * num(t)
    },
    $clamp: {
      minArgs: 3,
      maxArgs: 3,
      call: ([value, lo, hi]) => Math.min(Math.max(num(value), num(lo)), num(hi))
    },
    $bezier: {
      minArgs: 5,
      maxArgs: 5,
      call: ([t, x1, y1, x2, y2]) => cubicBezier(num(x1), num(y1), num(x2), num(y2))(num(t))
    },
    $spring: {
      minArgs: 3,
      maxArgs: 3,
      call: ([tSec, responseSec, dampingRatio]) => springStepResponse(num(tSec), num(responseSec), num(dampingRatio))
    }
  }
};
var mathBuiltins = {
  $min: {
    minArgs: 1,
    maxArgs: Infinity,
    call: (args) => Math.min(...args.map(num))
  },
  $max: {
    minArgs: 1,
    maxArgs: Infinity,
    call: (args) => Math.max(...args.map(num))
  },
  $abs: { minArgs: 1, maxArgs: 1, call: ([x]) => Math.abs(num(x)) },
  $floor: { minArgs: 1, maxArgs: 1, call: ([x]) => Math.floor(num(x)) },
  $ceil: { minArgs: 1, maxArgs: 1, call: ([x]) => Math.ceil(num(x)) },
  $mod: {
    minArgs: 2,
    maxArgs: 2,
    call: ([a, b]) => num(a) - num(b) * Math.floor(num(a) / num(b))
  },
  $sqrt: { minArgs: 1, maxArgs: 1, call: ([x]) => Math.sqrt(num(x)) },
  $exp: { minArgs: 1, maxArgs: 1, call: ([x]) => Math.exp(num(x)) },
  $pow: { minArgs: 2, maxArgs: 2, call: ([a, b]) => Math.pow(num(a), num(b)) },
  $sin: { minArgs: 1, maxArgs: 1, call: ([x]) => Math.sin(num(x)) },
  $cos: { minArgs: 1, maxArgs: 1, call: ([x]) => Math.cos(num(x)) },
  $lt: { minArgs: 2, maxArgs: 2, call: ([a, b]) => num(a) < num(b) },
  $lte: { minArgs: 2, maxArgs: 2, call: ([a, b]) => num(a) <= num(b) },
  $gte: { minArgs: 2, maxArgs: 2, call: ([a, b]) => num(a) >= num(b) },
  $ne: { minArgs: 2, maxArgs: 2, call: ([a, b]) => a !== b },
  $springStepValue: {
    minArgs: 9,
    maxArgs: 9,
    call: (args) => springStepFromArgs(args).value
  },
  $springStepVelocity: {
    minArgs: 9,
    maxArgs: 9,
    call: (args) => springStepFromArgs(args).velocity
  },
  $springStepSettled: {
    minArgs: 9,
    maxArgs: 9,
    call: (args) => springStepFromArgs(args).settled
  }
};
function springStepFromArgs(args) {
  const params = {
    mass: num(args[4]),
    stiffness: num(args[5]),
    damping: num(args[6])
  };
  return stepSpring1D(
    num(args[0]),
    num(args[1]),
    num(args[2]),
    num(args[3]),
    params,
    num(args[7]),
    num(args[8])
  );
}
for (const name of Object.keys(mathBuiltins)) {
  if (name in MOTION_REGISTRY_V1.builtins) {
    throw new Error(`motion-v2 builtin ${name} collides with motion-v1`);
  }
}
var MOTION_REGISTRY_V2 = {
  version: "motion-v2",
  builtins: __spreadValues(__spreadValues({}, MOTION_REGISTRY_V1.builtins), mathBuiltins)
};
function assertAdditiveRegistry(registry) {
  const frozen = new Set(V1_BUILTIN_NAMES);
  for (const name of Object.keys(registry.builtins)) {
    if (frozen.has(name)) {
      throw new Error(`Registry ${registry.version} shadows frozen formula-core builtin ${name}`);
    }
    if (!/^\$[A-Za-z_]\w*$/.test(name)) {
      throw new Error(`Registry ${registry.version} has invalid builtin name ${name}`);
    }
  }
}

// ../../../../turtle/lab/sandbox/formula-motion/src/motion/compile.ts
var FROZEN_BUILTINS = new Set(V1_BUILTIN_NAMES);
function arityLabel(minArgs, maxArgs) {
  return maxArgs === Infinity ? `at least ${minArgs}` : `${minArgs}..${maxArgs}`;
}
function validateCalls(node, registry) {
  switch (node.kind) {
    case "binop":
      validateCalls(node.left, registry);
      validateCalls(node.right, registry);
      return;
    case "unary":
      validateCalls(node.arg, registry);
      return;
    case "call": {
      const host = registry.builtins[node.name];
      if (!host && !FROZEN_BUILTINS.has(node.name)) {
        throw new Error(`Unknown function: ${node.name}`);
      }
      if (host && (node.args.length < host.minArgs || node.args.length > host.maxArgs)) {
        throw new Error(
          `${node.name} expects ${arityLabel(host.minArgs, host.maxArgs)} args, got ${node.args.length}`
        );
      }
      for (const arg of node.args) validateCalls(arg, registry);
      return;
    }
    default:
      return;
  }
}
function constant(value) {
  return { fn: () => value, isConst: true, constValue: value };
}
function fieldDep(node) {
  const path = node.path.join(".");
  return node.scope === "request" ? `@request.${path}` : path;
}
function compileNode(node, registry, deps) {
  switch (node.kind) {
    case "number":
    case "null":
    case "string":
    case "bool":
      return constant(node.kind === "null" ? null : node.value);
    case "field": {
      deps.add(fieldDep(node));
      const { path, scope } = node;
      return { fn: (ctx) => resolveField(ctx, path, scope), isConst: false };
    }
    case "unary": {
      const arg = compileNode(node.arg, registry, deps);
      if (arg.isConst) return constant(-Number(arg.constValue));
      return { fn: (ctx) => -Number(arg.fn(ctx)), isConst: false };
    }
    case "binop": {
      const left = compileNode(node.left, registry, deps);
      const right = compileNode(node.right, registry, deps);
      if (left.isConst && right.isConst) {
        const l = Number(left.constValue);
        const r = Number(right.constValue);
        switch (node.op) {
          case "+":
            return constant(l + r);
          case "-":
            return constant(l - r);
          case "*":
            return constant(l * r);
          case "/":
            return constant(l / r);
        }
      }
      switch (node.op) {
        case "+":
          return {
            fn: (ctx) => Number(left.fn(ctx)) + Number(right.fn(ctx)),
            isConst: false
          };
        case "-":
          return {
            fn: (ctx) => Number(left.fn(ctx)) - Number(right.fn(ctx)),
            isConst: false
          };
        case "*":
          return {
            fn: (ctx) => Number(left.fn(ctx)) * Number(right.fn(ctx)),
            isConst: false
          };
        case "/":
          return {
            fn: (ctx) => Number(left.fn(ctx)) / Number(right.fn(ctx)),
            isConst: false
          };
      }
    }
    case "call": {
      const host = registry.builtins[node.name];
      const args = node.args.map((arg) => compileNode(arg, registry, deps));
      if (host) {
        return {
          fn: (ctx) => host.call(args.map((arg) => arg.fn(ctx)), ctx),
          isConst: false
        };
      }
      const byNode = /* @__PURE__ */ new Map();
      node.args.forEach((argNode, i) => byNode.set(argNode, args[i].fn));
      if (args.every((arg) => arg.isConst)) {
        const constants = /* @__PURE__ */ new Map();
        node.args.forEach((argNode, i) => constants.set(argNode, args[i].constValue));
        const value = callBuiltin(
          node.name,
          node.args,
          { record: {} },
          (child) => constants.get(child)
        );
        return constant(value);
      }
      return {
        fn: (ctx) => callBuiltin(node.name, node.args, ctx, (child) => byNode.get(child)(ctx)),
        isConst: false
      };
    }
    default: {
      const _exhaustive = node;
      return _exhaustive;
    }
  }
}
var checked = /* @__PURE__ */ new WeakSet();
function compileAst(node, registry) {
  if (!checked.has(registry)) {
    assertAdditiveRegistry(registry);
    checked.add(registry);
  }
  validateCalls(node, registry);
  const deps = /* @__PURE__ */ new Set();
  const compiled = compileNode(node, registry, deps);
  const depsList = [...deps].sort();
  if (compiled.isConst) {
    const value = compiled.constValue;
    return { evaluate: () => value, deps: depsList };
  }
  return { evaluate: compiled.fn, deps: depsList };
}

// ../../../../turtle/lab/sandbox/formula-motion/src/motion/evaluate.ts
var validated = /* @__PURE__ */ new WeakSet();
function ensureRegistry(registry) {
  if (validated.has(registry)) return;
  assertAdditiveRegistry(registry);
  validated.add(registry);
}
function createExpressionCompiler(registry = MOTION_REGISTRY_V1) {
  ensureRegistry(registry);
  const cache = /* @__PURE__ */ new Map();
  return {
    get size() {
      return cache.size;
    },
    compile(source) {
      const hit = cache.get(source);
      if (hit) return hit;
      const ast = parse(source, "kernel-fn");
      const closure = compileAst(ast, registry);
      const compiled = {
        source,
        ast,
        deps: closure.deps,
        evaluate: closure.evaluate,
        evaluateNumber(ctx) {
          return Number(closure.evaluate(ctx));
        }
      };
      cache.set(source, compiled);
      return compiled;
    }
  };
}

// ../../../../turtle/lab/sandbox/formula-motion/src/motion/channels.ts
function compileChannelGroup(compiler, expressions) {
  const compiled = {};
  const deps = {};
  for (const [name, source] of Object.entries(expressions)) {
    const expr = compiler.compile(source);
    compiled[name] = expr;
    deps[name] = expr.deps;
  }
  const names = Object.keys(compiled);
  return {
    names,
    compiled,
    deps,
    sample(ctx) {
      const out = {};
      for (const name of names) out[name] = compiled[name].evaluate(ctx);
      return out;
    },
    sampleNumbers(ctx) {
      const out = {};
      for (const name of names) out[name] = compiled[name].evaluateNumber(ctx);
      return out;
    }
  };
}

// ../../../../turtle/lab/sandbox/formula-motion/src/horizon/sheet.ts
function createHorizonMotionSheet(registry = MOTION_REGISTRY_V2) {
  const compiler = createExpressionCompiler(registry);
  const curves = compileChannelGroup(compiler, HORIZON_MOTION_FORMULAS.curves);
  const reflow = compileChannelGroup(compiler, HORIZON_MOTION_FORMULAS.reflow);
  const clippedBox = compileChannelGroup(compiler, HORIZON_MOTION_FORMULAS.clippedBox);
  const shake = compileChannelGroup(compiler, HORIZON_MOTION_FORMULAS.shake);
  const ghost = compileChannelGroup(compiler, HORIZON_MOTION_FORMULAS.ghost);
  const spring = compileChannelGroup(compiler, HORIZON_MOTION_FORMULAS.spring);
  const springStep = compileChannelGroup(compiler, HORIZON_MOTION_FORMULAS.springStep);
  const panesIn = compileChannelGroup(compiler, HORIZON_MOTION_FORMULAS.panesIn);
  const tabFlip = compileChannelGroup(compiler, HORIZON_MOTION_FORMULAS.tabFlip);
  return {
    registryVersion: registry.version,
    formulaCount: compiler.size,
    curves,
    reflow,
    clippedBox,
    shake,
    ghost,
    spring,
    springStep,
    panesIn,
    tabFlip
  };
}
function rectRecord(prefix, rect) {
  return {
    [`${prefix}X`]: rect.x,
    [`${prefix}Y`]: rect.y,
    [`${prefix}W`]: rect.w,
    [`${prefix}H`]: rect.h
  };
}
function reflowRecord(from, to, eased) {
  return {
    record: __spreadProps(__spreadValues(__spreadValues({}, rectRecord("from", from)), rectRecord("to", to)), {
      eased
    })
  };
}
function ghostRecord(cur, target, dtSec, speed, epsilon) {
  return {
    record: {
      curX: cur.x,
      curY: cur.y,
      curW: cur.w,
      curH: cur.h,
      targetX: target.x,
      targetY: target.y,
      targetW: target.w,
      targetH: target.h,
      dtSec,
      speed,
      epsilon
    }
  };
}
function entryRecord(to, side, startRatio) {
  return {
    record: { toX: to.x, toY: to.y, toW: to.w, toH: to.h, side, startRatio }
  };
}
function sampleCurves(sheet, t) {
  const out = sheet.curves.sampleNumbers({ record: { t } });
  return {
    easeOutExpo: out.easeOutExpo,
    easeLayout: out.easeLayout,
    easeTab: out.easeTab
  };
}
function sampleReflow(sheet, from, to, eased) {
  const out = sheet.reflow.sample(reflowRecord(from, to, eased));
  return {
    tx: Number(out.tx),
    ty: Number(out.ty),
    clipRight: Number(out.clipRight),
    clipBottom: Number(out.clipBottom),
    active: Boolean(out.active)
  };
}
function sampleClippedBox(sheet, from, to, eased) {
  const out = sheet.clippedBox.sample(reflowRecord(from, to, eased));
  return {
    x: Number(out.x),
    y: Number(out.y),
    w: Number(out.w),
    h: Number(out.h),
    active: Boolean(out.active)
  };
}
function sampleShake(sheet, progress, amplitudePx) {
  return Number(sheet.shake.compiled.dx.evaluateNumber({ record: { progress, amplitude: amplitudePx } }));
}
function sampleGhost(sheet, cur, target, dtSec, speed = 24, epsilon = 0.5) {
  const out = sheet.ghost.sample(ghostRecord(cur, target, dtSec, speed, epsilon));
  return {
    rect: { x: Number(out.x), y: Number(out.y), w: Number(out.w), h: Number(out.h) },
    settled: Boolean(out.settled)
  };
}
function sampleSpring(sheet, tSec, responseSec, dampingRatio) {
  return Number(
    sheet.spring.compiled.position.evaluateNumber({
      record: { tSec, response: responseSec, damping: dampingRatio }
    })
  );
}
function sampleSpringStep(sheet, current, velocity, target, dtSec, mass, stiffness, damping, posE, velE) {
  const out = sheet.springStep.sample({
    record: {
      current,
      velocity,
      target,
      dtSec,
      mass,
      stiffness,
      damping,
      posE,
      velE
    }
  });
  return {
    value: Number(out.value),
    velocity: Number(out.velocity),
    settled: Boolean(out.settled)
  };
}
function samplePanesIn(sheet, to, side, startRatio) {
  const out = sheet.panesIn.sampleNumbers(entryRecord(to, side, startRatio));
  return { x: out.x, y: out.y, w: out.w, h: out.h };
}
function sampleTabFlip(sheet, prevLeft, nextLeft, threshold = 1) {
  const out = sheet.tabFlip.sample({ record: { prevLeft, nextLeft, threshold } });
  return { delta: Number(out.delta), include: Boolean(out.include) };
}

// ../../../../turtle/lab/sandbox/formula-motion/src/horizon/geometry.ts
var HORIZON_GEOMETRY_FORMULAS = {
  tokens: {
    paneInset: "$add($borderWidth, $panePadding)",
    paneRadius: "$add($wellRadius, $gap)",
    workspaceRadius: "$add($add($wellRadius, $gap), $gap)"
  },
  content: (() => {
    const insetX = "$add($add($borderWidth, $panePadding), $contentInsetSide)";
    const topHeader = "$if($gt($tabBarHeight, 0), $add($tabBarHeight, $headerGap), 0)";
    const toolbarInset = "$if($gt($toolbarHeight, 0), $add($toolbarHeight, $headerGap), 0)";
    const insetTop = `$add($add($add($borderWidth, $panePadding), ${topHeader}), ${toolbarInset})`;
    const insetBottom = "$add($add($borderWidth, $panePadding), $contentInsetBottom)";
    return {
      x: `$add($paneX, ${insetX})`,
      y: `$add($paneY, ${insetTop})`,
      w: `$max(0, $sub($paneW, $mul(2, ${insetX})))`,
      h: `$max(0, $sub($sub($paneH, ${insetTop}), ${insetBottom}))`
    };
  })()
};
function createHorizonGeometrySheet(registry = MOTION_REGISTRY_V2) {
  const compiler = createExpressionCompiler(registry);
  const tokens = compileChannelGroup(compiler, HORIZON_GEOMETRY_FORMULAS.tokens);
  const content = compileChannelGroup(compiler, HORIZON_GEOMETRY_FORMULAS.content);
  return {
    registryVersion: registry.version,
    formulaCount: compiler.size,
    tokens,
    content
  };
}
function contentRecord(pane, opts = {}) {
  var _a, _b, _c, _d, _e, _f, _g;
  return {
    record: {
      paneX: pane.x,
      paneY: pane.y,
      paneW: pane.w,
      paneH: pane.h,
      panePadding: (_a = opts.panePadding) != null ? _a : 6,
      borderWidth: (_b = opts.borderWidth) != null ? _b : 1,
      tabBarHeight: (_c = opts.tabBarHeight) != null ? _c : 28,
      headerGap: (_d = opts.headerGap) != null ? _d : 6,
      toolbarHeight: (_e = opts.toolbarHeight) != null ? _e : 0,
      contentInsetSide: (_f = opts.contentInsetSide) != null ? _f : 0,
      contentInsetBottom: (_g = opts.contentInsetBottom) != null ? _g : 0
    }
  };
}
function sampleContentRect(sheet, pane, opts = {}) {
  const out = sheet.content.sampleNumbers(contentRecord(pane, opts));
  return { x: out.x, y: out.y, w: out.w, h: out.h };
}
function tokenRecord(inputs = {}) {
  var _a, _b, _c, _d;
  return {
    record: {
      wellRadius: (_a = inputs.wellRadius) != null ? _a : 4,
      gap: (_b = inputs.gap) != null ? _b : 6,
      borderWidth: (_c = inputs.borderWidth) != null ? _c : 1,
      panePadding: (_d = inputs.panePadding) != null ? _d : 6
    }
  };
}
function sampleDerivedTokens(sheet, inputs = {}) {
  const out = sheet.tokens.sampleNumbers(tokenRecord(inputs));
  return {
    paneInset: out.paneInset,
    paneRadius: out.paneRadius,
    workspaceRadius: out.workspaceRadius
  };
}

// ../../../../turtle/lab/sandbox/formula-motion/src/motion/types.ts
function formula(expr) {
  return { expr };
}
function isFormula(value) {
  return typeof value === "object" && value !== null && typeof value.expr === "string";
}

// ../../../../turtle/lab/sandbox/formula-motion/src/motion/tree.ts
var FIELD_KEYS = [
  "enabled",
  "durationMs",
  "curve",
  "style",
  "minRatio",
  "pointerOnly",
  "reduced"
];
var DEFAULTS = {
  enabled: true,
  durationMs: 280,
  curve: "outExpo",
  style: "slide",
  minRatio: 1,
  pointerOnly: false,
  reduced: "shorten"
};
var REDUCED_MAX_DURATION_MS = 80;
function asFiniteNumber(field, value) {
  const n = Number(value);
  if (!Number.isFinite(n)) {
    throw new Error(`Motion field ${field} must evaluate to a finite number, got ${String(value)}`);
  }
  return n;
}
function normalizeField(field, value) {
  switch (field) {
    case "enabled":
    case "pointerOnly":
      return Boolean(value);
    case "durationMs": {
      const n = asFiniteNumber(field, value);
      if (n < 0) throw new Error(`Motion field durationMs must be >= 0, got ${n}`);
      return n;
    }
    case "minRatio": {
      const n = asFiniteNumber(field, value);
      if (n < 0 || n > 1) throw new Error(`Motion field minRatio must be in [0, 1], got ${n}`);
      return n;
    }
    case "curve":
    case "style":
      return String(value);
    case "reduced": {
      if (value !== "disable" && value !== "shorten") {
        throw new Error(`Motion field reduced must be "disable" or "shorten", got ${String(value)}`);
      }
      return value;
    }
  }
}
function createMotionTree(definition, registry = MOTION_REGISTRY_V1) {
  var _a, _b, _c;
  if (!definition.global) throw new Error("Motion tree requires a global leaf");
  const compiler = createExpressionCompiler(registry);
  const keys = Object.keys(definition);
  const compiled = /* @__PURE__ */ new Map();
  let compiledFormulaCount = 0;
  for (const leaf of keys) {
    const def = definition[leaf];
    const parent = leaf === "global" ? null : (_a = def.parent) != null ? _a : leaf === "global" ? null : "global";
    if (parent !== null && !definition[parent]) {
      throw new Error(`Motion leaf ${leaf} references missing parent ${parent}`);
    }
    const fields = {};
    for (const [key, value] of Object.entries(def)) {
      if (key === "parent") continue;
      if (!FIELD_KEYS.includes(key)) {
        throw new Error(`Motion leaf ${leaf} has unknown field ${key}`);
      }
      const field = key;
      if (isFormula(value)) {
        fields[field] = { kind: "formula", expr: compiler.compile(value.expr) };
        compiledFormulaCount++;
      } else {
        fields[field] = { kind: "literal", value };
      }
    }
    compiled.set(leaf, { parent, fields });
  }
  for (const leaf of keys) {
    const seen = /* @__PURE__ */ new Set();
    let cur = leaf;
    while (cur !== null) {
      if (seen.has(cur)) throw new Error(`Motion tree parent cycle at ${leaf}`);
      seen.add(cur);
      cur = (_c = (_b = compiled.get(cur)) == null ? void 0 : _b.parent) != null ? _c : null;
    }
  }
  function chainFor(leaf) {
    var _a2, _b2;
    const chain = [];
    let cur = leaf;
    while (cur !== null) {
      chain.push(cur);
      cur = (_b2 = (_a2 = compiled.get(cur)) == null ? void 0 : _a2.parent) != null ? _b2 : null;
    }
    return chain.reverse();
  }
  function resolve(leaf, options) {
    var _a2, _b2, _c2;
    const source = compiled.get(leaf);
    if (!source) throw new Error(`Unknown motion leaf ${leaf}`);
    const effectiveCause = (_a2 = options.cause) != null ? _a2 : "pointer";
    const fields = __spreadValues({}, DEFAULTS);
    const chain = chainFor(leaf);
    for (const id of chain) {
      const node = compiled.get(id);
      const ctxRecord = __spreadProps(__spreadValues(__spreadValues({}, (_b2 = options.vars) != null ? _b2 : {}), fields), {
        motion: options.motion,
        cause: effectiveCause
      });
      const ctx = { record: ctxRecord };
      const next = __spreadValues({}, fields);
      for (const key of FIELD_KEYS) {
        const field = node.fields[key];
        if (field === void 0) continue;
        const raw = field.kind === "formula" ? field.expr.evaluate(ctx) : field.value;
        const value = normalizeField(key, raw);
        switch (key) {
          case "enabled":
            next.enabled = value;
            break;
          case "durationMs":
            next.durationMs = value;
            break;
          case "curve":
            next.curve = value;
            break;
          case "style":
            next.style = value;
            break;
          case "minRatio":
            next.minRatio = value;
            break;
          case "pointerOnly":
            next.pointerOnly = value;
            break;
          case "reduced":
            next.reduced = value;
            break;
        }
      }
      Object.assign(fields, next);
      const override = (_c2 = options.overrides) == null ? void 0 : _c2[id];
      if (override) {
        for (const key of FIELD_KEYS) {
          const raw = override[key];
          if (raw === void 0) continue;
          fields[key] = normalizeField(key, raw);
        }
      }
    }
    if (options.motion === "none" || !fields.enabled || fields.pointerOnly && effectiveCause === "keyboard") {
      return __spreadProps(__spreadValues({
        leaf
      }, fields), {
        enabled: false,
        durationMs: 0,
        style: "none",
        minRatio: 1
      });
    }
    if (options.motion === "reduced") {
      if (fields.reduced === "disable") {
        return __spreadProps(__spreadValues({
          leaf
        }, fields), {
          enabled: false,
          durationMs: 0,
          style: "none",
          minRatio: 1
        });
      }
      return __spreadProps(__spreadValues({
        leaf
      }, fields), {
        enabled: true,
        durationMs: Math.min(REDUCED_MAX_DURATION_MS, fields.durationMs),
        curve: "outExpo",
        style: "fade",
        minRatio: 1
      });
    }
    return __spreadValues({ leaf }, fields);
  }
  return {
    leafIds: keys,
    compiledFormulaCount,
    resolve
  };
}

// ../../../../turtle/lab/sandbox/formula-motion/src/horizon/tree.ts
var horizonAnimationTree = createMotionTree({
  global: {
    enabled: true,
    durationMs: 280,
    curve: "outExpo",
    style: "slide",
    minRatio: 1,
    pointerOnly: false
  },
  panes: {
    parent: "global",
    durationMs: 280,
    curve: "springLayout",
    style: "slide",
    pointerOnly: true
  },
  panesIn: {
    parent: "panes",
    style: "slidefade",
    minRatio: 0.16,
    reduced: "disable"
  },
  panesMove: {
    parent: "panes",
    style: "slide",
    minRatio: 1,
    reduced: "disable"
  },
  panesOut: {
    parent: "panes",
    durationMs: 150,
    curve: "outExpo",
    style: "popin",
    minRatio: 0.96,
    reduced: "disable"
  },
  tabs: {
    parent: "global",
    durationMs: 170,
    curve: "tab",
    style: "slide"
  },
  tabsIn: {
    parent: "tabs",
    style: "popin",
    minRatio: 0.88,
    reduced: "disable"
  },
  tabsMove: {
    parent: "tabs",
    curve: "tab",
    style: "slide",
    minRatio: 1,
    reduced: "disable"
  },
  tabsOut: {
    parent: "tabs",
    durationMs: formula("$round($mul($durationMs, 0.8))"),
    style: "popin",
    minRatio: 0.86,
    reduced: "disable"
  },
  overlays: {
    parent: "global",
    durationMs: 200,
    curve: "layout",
    style: "popin",
    minRatio: 0.95,
    pointerOnly: false
  },
  overlaysIn: {
    parent: "overlays",
    durationMs: 200
  },
  overlaysOut: {
    parent: "overlays",
    durationMs: 150
  },
  workspaces: {
    parent: "global",
    durationMs: 240,
    curve: "layout",
    style: "slidefade",
    minRatio: 0.2,
    pointerOnly: true,
    reduced: "disable"
  },
  fadeSwitch: {
    parent: "global",
    durationMs: 150,
    curve: "outExpo",
    style: "fade",
    minRatio: 1,
    pointerOnly: false
  }
});
function resolveHorizonAnimationLeaf(leaf, motion, cause = "pointer", overrides) {
  const res = horizonAnimationTree.resolve(leaf, { motion, cause, overrides });
  return {
    leaf: res.leaf,
    enabled: res.enabled,
    durationMs: res.durationMs,
    curve: res.curve,
    style: res.style,
    minRatio: res.minRatio,
    pointerOnly: res.pointerOnly
  };
}

// ../../../../turtle/lab/sandbox/formula-motion/src/horizon/adapter.ts
var GHOST_LERP_SPEED = 24;
var TAB_FLIP_THRESHOLD_PX = 1;
var horizonMotionSheet = createHorizonMotionSheet();
var horizonGeometrySheet = createHorizonGeometrySheet();
function curveValue(group, name, t) {
  return Number(group.compiled[name].evaluate({ record: { t } }));
}
function easeOutExpo(t) {
  return curveValue(horizonMotionSheet.curves, "easeOutExpo", t);
}
function easeLayout(t) {
  return curveValue(horizonMotionSheet.curves, "easeLayout", t);
}
function easeTab(t) {
  return curveValue(horizonMotionSheet.curves, "easeTab", t);
}
function resolveAnimationLeaf(leaf, motion, cause = "pointer", overrides) {
  return resolveHorizonAnimationLeaf(leaf, motion, cause, overrides);
}
function computeReflowTransform(from, to, easedProgress) {
  const out = horizonMotionSheet.reflow.sample({
    record: {
      fromX: from.x,
      fromY: from.y,
      fromW: from.w,
      fromH: from.h,
      toX: to.x,
      toY: to.y,
      toW: to.w,
      toH: to.h,
      eased: easedProgress
    }
  });
  return {
    tx: Number(out.tx),
    ty: Number(out.ty),
    clipRight: Number(out.clipRight),
    clipBottom: Number(out.clipBottom),
    active: Boolean(out.active)
  };
}
function computeClippedReflowBox(from, to, easedProgress) {
  const out = horizonMotionSheet.clippedBox.sample({
    record: {
      fromX: from.x,
      fromY: from.y,
      fromW: from.w,
      fromH: from.h,
      toX: to.x,
      toY: to.y,
      toW: to.w,
      toH: to.h,
      eased: easedProgress
    }
  });
  return {
    x: Number(out.x),
    y: Number(out.y),
    w: Number(out.w),
    h: Number(out.h),
    active: Boolean(out.active)
  };
}
function computeShakeOffset(progress, amplitudePx = 5) {
  return Number(
    horizonMotionSheet.shake.compiled.dx.evaluate({
      record: { progress, amplitude: amplitudePx }
    })
  );
}
function lerpRect(current, target, dtSec, speed = GHOST_LERP_SPEED, epsilon = 0.5) {
  const out = horizonMotionSheet.ghost.sample({
    record: {
      curX: current.x,
      curY: current.y,
      curW: current.w,
      curH: current.h,
      targetX: target.x,
      targetY: target.y,
      targetW: target.w,
      targetH: target.h,
      dtSec,
      speed,
      epsilon
    }
  });
  return {
    rect: { x: Number(out.x), y: Number(out.y), w: Number(out.w), h: Number(out.h) },
    settled: Boolean(out.settled)
  };
}
function computeTabFlipDeltas(prevLefts, nextLefts, thresholdPx = TAB_FLIP_THRESHOLD_PX) {
  const deltas = /* @__PURE__ */ new Map();
  const flip = horizonMotionSheet.tabFlip;
  nextLefts.forEach((nextLeft, id) => {
    const prevLeft = prevLefts.get(id);
    if (prevLeft === void 0) return;
    const out = flip.sample({
      record: { prevLeft, nextLeft, threshold: thresholdPx }
    });
    if (Boolean(out.include)) deltas.set(id, Number(out.delta));
  });
  return deltas;
}
function computePaneEntryFromRect(to, side, startRatio = 0.16) {
  const r = Math.min(0.95, Math.max(0.05, startRatio));
  const out = horizonMotionSheet.panesIn.sample({
    record: {
      toX: to.x,
      toY: to.y,
      toW: to.w,
      toH: to.h,
      side,
      startRatio: r
    }
  });
  return { x: Number(out.x), y: Number(out.y), w: Number(out.w), h: Number(out.h) };
}
function contentRectForPane(paneRect, opts = {}) {
  var _a, _b, _c, _d, _e, _f, _g;
  const group = horizonGeometrySheet.content;
  const out = group.sample({
    record: {
      paneX: paneRect.x,
      paneY: paneRect.y,
      paneW: paneRect.w,
      paneH: paneRect.h,
      panePadding: (_a = opts.panePadding) != null ? _a : 6,
      borderWidth: (_b = opts.borderWidth) != null ? _b : 1,
      tabBarHeight: (_c = opts.tabBarHeight) != null ? _c : 28,
      headerGap: (_d = opts.headerGap) != null ? _d : 6,
      toolbarHeight: (_e = opts.toolbarHeight) != null ? _e : 0,
      contentInsetSide: (_f = opts.contentInsetSide) != null ? _f : 0,
      contentInsetBottom: (_g = opts.contentInsetBottom) != null ? _g : 0
    }
  });
  return { x: Number(out.x), y: Number(out.y), w: Number(out.w), h: Number(out.h) };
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
function springParamsForCurve2(curve) {
  return springParamsForCurve(curve);
}
function springAxis(current, velocity, target, dtSec, params, posEpsilon, velEpsilon) {
  const out = horizonMotionSheet.springStep.sample({
    record: {
      current,
      velocity,
      target,
      dtSec,
      mass: params.mass,
      stiffness: params.stiffness,
      damping: params.damping,
      posE: posEpsilon,
      velE: velEpsilon
    }
  });
  return {
    value: Number(out.value),
    velocity: Number(out.velocity),
    settled: Boolean(out.settled)
  };
}
function stepSpringRect(state, target, dtSec, params, posEpsilon = 0.4, velEpsilon = 2) {
  const sx = springAxis(state.x, state.vx, target.x, dtSec, params, posEpsilon, velEpsilon);
  const sy = springAxis(state.y, state.vy, target.y, dtSec, params, posEpsilon, velEpsilon);
  const sw = springAxis(state.w, state.vw, target.w, dtSec, params, posEpsilon, velEpsilon);
  const sh = springAxis(state.h, state.vh, target.h, dtSec, params, posEpsilon, velEpsilon);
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
export {
  GHOST_LERP_SPEED,
  HORIZON_GEOMETRY_FORMULAS,
  HORIZON_MOTION_FORMULAS,
  TAB_FLIP_THRESHOLD_PX,
  computeClippedReflowBox,
  computePaneEntryFromRect,
  computeReflowTransform,
  computeShakeOffset,
  computeTabFlipDeltas,
  contentRecord,
  contentRectForPane,
  createHorizonGeometrySheet,
  createHorizonMotionSheet,
  createSpringRectState,
  easeLayout,
  easeOutExpo,
  easeTab,
  entryRecord,
  ghostRecord,
  horizonAnimationTree,
  horizonGeometrySheet,
  horizonMotionSheet,
  lerpRect,
  rectRecord,
  reflowRecord,
  resolveAnimationLeaf,
  resolveHorizonAnimationLeaf,
  sampleClippedBox,
  sampleContentRect,
  sampleCurves,
  sampleDerivedTokens,
  sampleGhost,
  samplePanesIn,
  sampleReflow,
  sampleShake,
  sampleSpring,
  sampleSpringStep,
  sampleTabFlip,
  springParamsForCurve2 as springParamsForCurve,
  stepSpringRect,
  tokenRecord
};
