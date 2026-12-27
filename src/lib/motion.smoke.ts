// ADR-0006 smoke: `bun src/lib/motion.smoke.ts`
import {
	programmaticScrollBehavior,
	resolveEffectiveMotion
} from './motion.ts';

if (resolveEffectiveMotion('none') !== 'none') throw new Error('none should stay none');
if (resolveEffectiveMotion('reduced') !== 'reduced') throw new Error('reduced should stay reduced');
if (programmaticScrollBehavior('full') !== 'smooth') throw new Error('full scroll');
if (programmaticScrollBehavior('reduced') !== 'instant') throw new Error('reduced scroll');

console.log('motion smoke: ok');
