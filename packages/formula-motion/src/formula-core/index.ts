import type { DialectTag, ExprNode } from './ir.ts';
import type { EvalContextV1 } from './context.ts';
import { parse, tokenize as tokenizeExpr, ParseError } from './parse.ts';
import { serialize as serializeNode } from './serialize.ts';
import { evaluateNode } from './evaluate.ts';

export type { DialectTag, ExprNode, EvalContextV1 };
export { ParseError } from './parse.ts';
export { V1_BUILTIN_NAMES } from './registry.ts';
export { parse, tokenizeExpr as tokenize, serializeNode as serialize, evaluateNode as evaluate };

export function parseAndEvaluate(
  expr: string,
  dialect: DialectTag,
  context: EvalContextV1,
): unknown {
  const ast = parse(expr, dialect);
  return evaluateNode(ast, context);
}

export function roundtripCanonical(expr: string, dialect: DialectTag): string {
  const ast = parse(expr, dialect);
  return serializeNode(ast, dialect);
}
