/**
 * Horizon motion channels expressed in formula-core + motion-v2.
 *
 * Inputs are flat scalars on the evaluation record. The host still owns
 * rectangles, retargeting, and lifecycle; every scalar transform/curve sample
 * below is formula-driven.
 */

function buildReflow() {
	const rem = '$sub(1, $clamp($eased, 0, 1))'
	const active = `$gt(${rem}, 0.0005)`
	return {
		tx: `$if(${active}, $mul($sub($fromX, $toX), ${rem}), 0)`,
		ty: `$if(${active}, $mul($sub($fromY, $toY), ${rem}), 0)`,
		clipRight: `$if(${active}, $max(0, $mul($sub($toW, $fromW), ${rem})), 0)`,
		clipBottom: `$if(${active}, $max(0, $mul($sub($toH, $fromH), ${rem})), 0)`,
		active,
	}
}

function buildClippedBox() {
	const rem = '$sub(1, $clamp($eased, 0, 1))'
	const active = `$gt(${rem}, 0.0005)`
	return {
		x: `$if(${active}, $add($toX, $mul($sub($fromX, $toX), ${rem})), $toX)`,
		y: `$if(${active}, $add($toY, $mul($sub($fromY, $toY), ${rem})), $toY)`,
		w: `$if(${active}, $max(0, $sub($toW, $max(0, $mul($sub($toW, $fromW), ${rem})))), $toW)`,
		h: `$if(${active}, $max(0, $sub($toH, $max(0, $mul($sub($toH, $fromH), ${rem})))), $toH)`,
		active,
	}
}

function buildGhost() {
	const dt = '$clamp($dtSec, 0.001, 0.05)'
	const k = `$sub(1, $exp($mul($mul(-1, $speed), ${dt})))`
	const next = (cur: string, target: string) => `$add($${cur}, $mul($sub($${target}, $${cur}), ${k}))`
	const nx = next('curX', 'targetX')
	const ny = next('curY', 'targetY')
	const nw = next('curW', 'targetW')
	const nh = next('curH', 'targetH')
	const settled = `$lt($max($abs($sub(${nx}, $targetX)), $abs($sub(${ny}, $targetY)), $abs($sub(${nw}, $targetW)), $abs($sub(${nh}, $targetH))), $epsilon)`
	return {
		x: `$if(${settled}, $targetX, ${nx})`,
		y: `$if(${settled}, $targetY, ${ny})`,
		w: `$if(${settled}, $targetW, ${nw})`,
		h: `$if(${settled}, $targetH, ${nh})`,
		settled,
	}
}

function buildPanesIn() {
	const r = '$clamp($startRatio, 0.05, 0.95)'
	return {
		x: `$if($eq($side, "right"), $add($toX, $mul($toW, $sub(1, ${r}))), $toX)`,
		y: `$if($eq($side, "bottom"), $add($toY, $mul($toH, $sub(1, ${r}))), $toY)`,
		w: `$if($eq($side, "right"), $mul($toW, ${r}), $if($eq($side, "left"), $mul($toW, ${r}), $toW))`,
		h: `$if($eq($side, "top"), $mul($toH, ${r}), $if($eq($side, "bottom"), $mul($toH, ${r}), $toH))`,
	}
}

export const HORIZON_MOTION_FORMULAS = {
	curves: {
		easeOutExpo:
			'$if($gt($t, 0), $if($gte($t, 1), 1, $sub(1, $pow(2, $mul(-10, $t)))), 0)',
		easeLayout: '$bezier($t, 0.16, 1, 0.3, 1)',
		easeTab: '$bezier($t, 0.2, 0, 0, 1)',
	},
	reflow: buildReflow(),
	clippedBox: buildClippedBox(),
	shake: {
		dx: `$if($gt($progress, 0), $if($lt($progress, 1), $mul($sin($mul($progress, 15.707963267948966)), $mul($sub(1, $progress), $amplitude)), 0), 0)`,
	},
	ghost: buildGhost(),
	spring: {
		position: '$spring($tSec, $response, $damping)',
	},
	springStep: {
		value: '$springStepValue($current, $velocity, $target, $dtSec, $mass, $stiffness, $damping, $posE, $velE)',
		velocity:
			'$springStepVelocity($current, $velocity, $target, $dtSec, $mass, $stiffness, $damping, $posE, $velE)',
		settled:
			'$springStepSettled($current, $velocity, $target, $dtSec, $mass, $stiffness, $damping, $posE, $velE)',
	},
	panesIn: buildPanesIn(),
	tabFlip: {
		delta: '$sub($prevLeft, $nextLeft)',
		include: '$gte($abs($sub($prevLeft, $nextLeft)), $threshold)',
	},
} as const
