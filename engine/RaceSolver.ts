import { assert } from './assert';

import { Strategy, Aptitude, HorseParameters, StrategyHelpers } from './HorseTypes';
import { CourseData, CourseHelpers, Phase } from './CourseData';
import { Region } from './Region';
import { PRNG, Rule30CARng } from './Random';
import type { HpPolicy } from './HpPolicy';
import { wisPhase } from '../src/wis';  // [攻略網]

namespace Speed {
	export const StrategyPhaseCoefficient = Object.freeze([
		[], // strategies start numbered at 1
		[1.0, 0.98, 0.962],
		[0.978, 0.991, 0.975],
		[0.938, 0.998, 0.994],
		[0.931, 1.0, 1.0],
		[1.063, 0.962, 0.95]
	].map(a => Object.freeze(a)));
	export const DistanceProficiencyModifier = Object.freeze([1.05, 1.0, 0.9, 0.8, 0.6, 0.4, 0.2, 0.1]);
}

function baseSpeed(course: CourseData) {
	return 20.0 - (course.distance - 2000) / 1000.0;
}

function baseTargetSpeed(horse: HorseParameters, course: CourseData, phase: Phase) {
	return baseSpeed(course) * Speed.StrategyPhaseCoefficient[horse.strategy][phase] +
		+(phase == 2) * Math.sqrt(500.0 * horse.speed) *
		Speed.DistanceProficiencyModifier[horse.distanceAptitude] *
		0.002;
}

export namespace StaminaSyoubu {
	export function distanceFactor(distance: number) {
		if (distance < 2101) return 0.0;
		else if (distance < 2201) return 0.5;
		else if (distance < 2401) return 1.0;
		else if (distance < 2601) return 1.5;  // [攻略網] 2024/10/29 改版後的值，原本 1.2
		else return 1.8;  // [攻略網] 原本 1.5
	}

	export function calcApproximateModifier(stamina: number, distance: number) {
		const randomFactor = 1.0;  // TODO implement random factor scaling based on power (unclear how this works currently)
		return Math.sqrt(stamina - 1200) * 0.0085 * distanceFactor(distance) * randomFactor;
	}
}

function lastSpurtSpeed(horse: HorseParameters, course: CourseData) {
	let v = (baseTargetSpeed(horse, course, 2) + 0.01 * baseSpeed(course)) * 1.05 +
		Math.sqrt(500.0 * horse.speed) * Speed.DistanceProficiencyModifier[horse.distanceAptitude] * 0.002 +
		Math.pow(450.0 * horse.guts, 0.597) * 0.0001;
	return v;
}

namespace Acceleration {
	export const StrategyPhaseCoefficient = Object.freeze([
		[],
		[1.0, 1.0, 0.996],
		[0.985, 1.0, 0.996],
		[0.975, 1.0, 1.0],
		[0.945, 1.0, 0.997],
		[1.17, 0.94, 0.956]
	].map(a => Object.freeze(a)));
	export const GroundTypeProficiencyModifier = Object.freeze([1.05, 1.0, 0.9, 0.8, 0.7, 0.5, 0.3, 0.1]);
	export const DistanceProficiencyModifier = Object.freeze([1.0, 1.0, 1.0, 1.0, 1.0, 0.6, 0.5, 0.4]);
}

const BaseAccel = 0.0006;
const UphillBaseAccel = 0.0004;

function baseAccel(baseAccel: number, horse: HorseParameters, phase: Phase) {
	return baseAccel * Math.sqrt(500.0 * horse.power) *
	  Acceleration.StrategyPhaseCoefficient[horse.strategy][phase] *
	  Acceleration.GroundTypeProficiencyModifier[horse.surfaceAptitude] *
	  Acceleration.DistanceProficiencyModifier[horse.distanceAptitude];
}

const PhaseDeceleration = [-1.2, -0.8, -1.0];

namespace PositionKeep {
	export const BaseMinimumThreshold = Object.freeze([0, 0, 3.0, 6.5, 7.5]);
	export const BaseMaximumThreshold = Object.freeze([0, 0, 5.0, 7.0, 8.0]);

	export function courseFactor(distance: number) {
		return 0.0008 * (distance - 1000) + 1.0;
	}

	export function minThreshold(strategy: Strategy, distance: number) {
		// senkou minimum threshold is a constant 3.0 independent of the course factor for some reason
		return BaseMinimumThreshold[strategy] * (strategy == Strategy.Senkou ? 1.0 : courseFactor(distance));
	}

	export function maxThreshold(strategy: Strategy, distance: number) {
		return BaseMaximumThreshold[strategy] * courseFactor(distance);
	}
}

// these are commonly initialized with a negative number and then checked >= 0 to see if a duration is up
// (the reason for doing that instead of initializing with 0 and then checking against the duration is if
// the code that checks for the duration expiring is separate from the code that initializes the timer and
// has to deal with different durations)
export class Timer {
	constructor(public t: number) {}
}

// kahan-babuška-neumaier sum since we are specifically interested in the property that for any sequence
// a₀…aₙ adding aᵢ in any order interleaved with -aᵢ in any other order always results in acc+err == 0.0
// strictly speaking, i'm not sure this guarantees that, but in practice it does very well
export class CompensatedAccumulator {
	constructor(public acc: number, public err: number = 0.0) {}

	add(n: number) {
		const t = this.acc + n;
		if (Math.abs(this.acc) >= Math.abs(n)) {
			this.err += (this.acc - t) + n;
		} else {
			this.err += (n - t) + this.acc;
		}
		this.acc = t;
	}
}

export interface RaceState {
	readonly accumulatetime: Readonly<Timer>
	readonly activateCount: readonly number[]
	readonly activateCountHeal: number
	readonly activateCountLastFrame: number
	readonly currentSpeed: number
	readonly isLastSpurt: boolean
	readonly lastSpurtSpeed: number
	readonly lastSpurtTransition: number
	readonly isDownhillMode: boolean
	readonly isPaceDown: boolean
	readonly isKakari: boolean
	readonly temptationCount: number
	readonly phase: Phase
	readonly pos: number
	readonly hp: Readonly<HpPolicy>
	readonly randomLot: number
	readonly startDelay: number
	readonly gateRoll: number
	readonly usedSkills: ReadonlySet<string>
}

export type DynamicCondition = (state: RaceState) => boolean;

export const enum Perspective {
	Self = 1,
	Other = 2,
	Any = 3
}

export const enum SkillType {
	Noop = 0,
	SpeedUp = 1,
	StaminaUp = 2,
	PowerUp = 3,
	GutsUp = 4,
	WisdomUp = 5,
	Recovery = 9,
	MultiplyStartDelay = 10,
	ExtendKakari = 13,
	SetStartDelay = 14,
	CurrentSpeed = 21,
	CurrentSpeedWithNaturalDeceleration = 22,
	TargetSpeed = 27,
	ModifyKakariChance = 29,
	Accel = 31,
	ActivateRandomGold = 37,
	ExtendEvolvedDuration = 42
}

export const enum SkillRarity { White = 1, Gold, Unique, Evolution = 6 }

export interface SkillEffect {
	type: SkillType
	baseDuration: number
	modifier: number
}

export interface PendingSkill {
	skillId: string
	perspective?: Perspective
	rarity: SkillRarity
	trigger: Region
	extraCondition: DynamicCondition
	effects: SkillEffect[]
}

interface ActiveSkill {
	skillId: string
	perspective?: Perspective
	durationTimer: Timer
	modifier: number
}

function noop(x: unknown) {}

// [攻略網] 腳程十足的係數，出自 Race Mechanics 公式整理，和 umasim 相同
const ChargePower = {
	Strategy: [[], [0, 1.0, 0.7, 0.75, 0.7, 1.0], [0, 1.0, 0.8, 0.7, 0.75, 1.0], [0, 1.0, 0.9, 0.875, 0.86, 1.0], [0, 1.0, 0.9, 1.0, 0.9, 1.0]],  // 短、哩、中、長 × 逃、先、差、追、大逃
	Time: [0, 0.45, 1.0, 0.875, 0.8]
};

export class RaceSolver {
	accumulatetime: Timer
	pos: number
	minSpeed: number
	currentSpeed: number
	targetSpeed: number
	accel: number
	baseTargetSpeed: number[]
	lastSpurtSpeed: number
	syoubuSpeed: number  // [攻略網] 持久力對決：要達到的全力衝刺速度，發動後變成 Infinity
	lastSpurtTransition: number
	sectionModifier: number[]
	baseAccel: number[]
	horse: { -readonly[P in keyof HorseParameters]: HorseParameters[P] }
	course: CourseData
	hp: HpPolicy
	rng: PRNG
	gorosiRng: PRNG
	paceEffectRng: PRNG
	hillRng: PRNG[]
	timers: Timer[]
	startDash: boolean
	startDelay: number
	gateRoll: number
	randomLot: number
	isLastSpurt: boolean
	phase: Phase
	nextPhaseTransition: number
	activeTargetSpeedSkills: ActiveSkill[]
	wisCoef: number  // [攻略網] 智力超過 1200 的提速加成係數，見 src/wis.ts
	activeCurrentSpeedSkills: (ActiveSkill & {naturalDeceleration: boolean})[]
	activeAccelSkills: ActiveSkill[]
	pendingSkills: PendingSkill[]
	pendingRemoval: Set<string>
	usedSkills: Set<string>
	nHills: number
	hillIdx: number
	slopePer: number
	hillStart: number[]
	hillEnd: number[]
	isDownhillMode: boolean
	downhillTimer: Timer
	activateCount: number[]
	activateCountHeal: number
	activateCountLastFrame: number
	onSkillActivate: (s: RaceSolver, skillId: string, perspective: Perspective) => void
	onSkillDeactivate: (s: RaceSolver, skillId: string, perspective: Perspective) => void
	sectionLength: number
	kakariStart: number
	kakariDuration: number
	kakariTimer: Timer
	isKakari: boolean
	temptationCount: number
	pacer: RaceSolver | null
	isPaceDown: boolean
	posKeepMinThreshold: number
	posKeepMaxThreshold: number
	posKeepCooldown: Timer
	posKeepEnd: number
	posKeepSpeedCoef: number
	posKeepEffectStart: number
	posKeepEffectExitDistance: number
	updatePositionKeep: () => void

	modifiers: {
		targetSpeed: CompensatedAccumulator
		currentSpeed: CompensatedAccumulator
		accel: CompensatedAccumulator
		oneFrameAccel: number
		specialSkillDurationScaling: number
		kakariChance: number
	}

	constructor(params: {
		horse: HorseParameters,
		course: CourseData,
		rng: PRNG,
		skills: PendingSkill[],
		hp: HpPolicy,
		pacer?: RaceSolver,
		onSkillActivate?: (s: RaceSolver, skillId: string, perspective: Perspective) => void,
		onSkillDeactivate?: (s: RaceSolver, skillId: string, perspective: Perspective) => void,
		wisCoef?: number
	}) {
		this.wisCoef = params.wisCoef || 0;
		// clone since green skills may modify the stat values
		this.horse = Object.assign({}, params.horse);
		this.course = params.course;
		this.hp = params.hp;
		this.pacer = params.pacer || null;
		this.rng = params.rng;
		this.pendingSkills = params.skills.slice();  // copy since we remove from it
		this.pendingRemoval = new Set();
		this.usedSkills = new Set();
		this.gorosiRng = new Rule30CARng(this.rng.int32());
		this.paceEffectRng = this.rng;  // [攻略網] 沿用固定亂數
		this.timers = [];
		this.accumulatetime = this.getNewTimer();
		// bit of a hack because implementing post_number is surprisingly annoying, since we don't have RaceParameters.numUmas available here
		// and can't draw random numbers in the conditions. instead what we do is draw a random number here that decides the gate, and then
		// in the post_number dynamic condition we mod that by the number of umas to figure out our starting position, and then figure out
		// which gate block that is in. however, n%k is not in general uniformly distributed for a random n, and we can't/don't want to instantiate
		// a new rng instance in the dynamic condition for rejection sampling. fortunately n%k IS uniformly distributed when n_max ≡ k - 1 (mod k)
		// the smallest n_max where that is true for every k in [1,18] is lcm(1, 2, … 18) - 1 (n_max ≡ k-1 (mod k) means k divides n_max+1. the
		// smallest n_max where this is true for every k = 1, 2, … 18 is lcm(1, 2, … 18) - 1), which is 12252239. since PRNG#uniform excludes its
		// upper bound, just generate up to lcm(1, 2, … 18) = 12252240
		this.gateRoll = this.rng.uniform(12252240);
		this.randomLot = this.rng.uniform(100);
		this.phase = 0;
		this.nextPhaseTransition = CourseHelpers.phaseStart(this.course.distance, 1);
		this.activeTargetSpeedSkills = [];
		this.activeCurrentSpeedSkills = [];
		this.activeAccelSkills = [];
		this.activateCount = [0,0,0];
		this.activateCountHeal = 0;
		this.activateCountLastFrame = 0;
		this.onSkillActivate = params.onSkillActivate || noop;
		this.onSkillDeactivate = params.onSkillDeactivate || noop;
		this.sectionLength = this.course.distance / 24.0;
		this.isPaceDown = false;
		this.posKeepMinThreshold = PositionKeep.minThreshold(this.horse.strategy, this.course.distance);
		this.posKeepMaxThreshold = PositionKeep.maxThreshold(this.horse.strategy, this.course.distance);
		this.posKeepCooldown = this.getNewTimer();
		// NB. in the actual game, position keep continues for 10 sections. however we're really only interested in pace down at
		// the beginning, which is somewhat predictable. arbitrarily cap at 5.
		this.posKeepEnd = this.sectionLength * 5.0;
		this.posKeepSpeedCoef = 1.0;
		if (StrategyHelpers.strategyMatches(this.horse.strategy, Strategy.Nige) || this.pacer == null) {
			this.updatePositionKeep = noop as any;
		} else {
			this.updatePositionKeep = this.updatePositionKeepNonNige;
		}

		this.modifiers = {
			targetSpeed: new CompensatedAccumulator(0.0),
			currentSpeed: new CompensatedAccumulator(0.0),
			accel: new CompensatedAccumulator(0.0),
			oneFrameAccel: 0.0,
			specialSkillDurationScaling: 1.0,
			kakariChance: 0.0
		};

		// must come before the first round of skill activations so concen etc can modify it
		this.startDelay = 0.1 * this.rng.random();
		if (this.pacer) {
			this.pacer.startDelay = 0.0;
			// NB. we skip updating the pacer in step() below if accumulatetime < dt so this effectively just synchronizes start times.
			// not entirely sure this is the correct thing to do, but i consider it somewhat logical to minimize rng-start-delay introduced
			// differences that we're not particularly interested in.
		}

		this.pos = 0.0;
		this.accel = 0.0;
		this.currentSpeed = 3.0;
		this.targetSpeed = 0.85 * baseSpeed(this.course);
		this.processSkillActivations();  // activate gate skills (must come before setting minimum speed because green skills can modify guts)
		this.minSpeed = 0.85 * baseSpeed(this.course) + Math.sqrt(200.0 * this.horse.guts) * 0.001;
		this.startDash = true;
		this.modifiers.accel.add(24.0);  // start dash accel

		// comes after skill activations because if we start on a hill int greens affect our downhill mode check
		this.initHills();

		// similarly this must also come after the first round of skill activations
		this.baseTargetSpeed = ([0,1,2] as Phase[]).map(phase => baseTargetSpeed(this.horse, this.course, phase));
		this.lastSpurtSpeed = lastSpurtSpeed(this.horse, this.course);
		this.syoubuSpeed = this.course.distance > 2100 ? this.lastSpurtSpeed : Infinity;  // [攻略網]
		this.lastSpurtTransition = -1;

		// roll for section first and then do the check second to avoid rolling the rng a data-dependent number of times
		// i.e., if we did the obvious thing and did if (kakariCheck(rng)) { kakariStart = f(rng); } then the rng advances
		// a different number of times depending on wisdom, whereas in this order it always advances twice
		this.kakariStart = (2 + this.rng.uniform(7)) * this.sectionLength;
		if (this.rng.random() > Math.pow(0.65 / Math.log10(0.1 * this.horse.wisdom + 1), 2) + this.modifiers.kakariChance) {
			this.kakariStart = this.course.distance + 9999;
		}
		// the way this works in the game is that it rolls for kakari to end every 3 seconds (max 12s), and then after exiting re-applies kakari
		// for the duration of any kakari debuffs
		// however, the kakari exit roll is not dependent on any runtime race information nor any horse/course/etc data. thus there's no difference
		// between rolling k times here and instantiating a hypothetical kakariRng and rolling that k times at runtime. a corollary of this is that
		// it doesn't matter whether we apply kakari debuffs after exiting or just extend the timer.
		this.kakariDuration = 3.0 * [0.0, this.rng.random(), this.rng.random(), this.rng.random(), 1.0].findIndex(x => x > 0.45);
		this.kakariTimer = this.getNewTimer();
		this.isKakari = false;
		this.temptationCount = 0;

		this.sectionModifier = Array.from({length: 24}, () => {
			const max = this.horse.wisdom / 5500.0 * Math.log10(this.horse.wisdom * 0.1);
			const factor = (max - 0.65 + this.rng.random() * 0.65) / 100.0;
			return baseSpeed(this.course) * factor;
		});
		this.sectionModifier.push(0.0);  // last tick after the race is done, or in a comparison in case one uma runs off the end of the track

		this.hp.init(this.horse);

		this.baseAccel = ([0,1,2,0,1,2] as Phase[]).map((phase,i) => baseAccel(i > 2 ? UphillBaseAccel : BaseAccel, this.horse, phase));
	}

	/**
	 * [攻略網] 複製現在的狀態、換上另一組還沒發動的技能繼續跑。技能發動前和沒帶技能時完全一樣，所以不用每次都從起跑重跑（src/core.ts 的 Bench）。
	 * into＝寫進這個正常建立過的物件（會蓋掉它原本的內容）；憑空複製的物件跑起來慢好幾倍，要拿去跑的一定要給
	 * 只能用在 hp 沒有狀態（NoopHpPolicy）、rng 固定的時候，這兩個是共用的
	 */
	fork(skills: PendingSkill[], wisCoef: number, into?: RaceSolver): RaceSolver {
		const pacer = into?.pacer, s: RaceSolver = Object.assign(into ?? Object.create(RaceSolver.prototype), this), timers = this.timers, mods = this.modifiers;
		s.timers = timers.map(t => new Timer(t.t));
		const timer = (t: Timer) => s.timers[timers.indexOf(t)], sum = (x: CompensatedAccumulator) => new CompensatedAccumulator(x.acc, x.err), live = <T extends ActiveSkill>(l: T[]) => l.map(x => ({...x, durationTimer: timer(x.durationTimer)}));
		s.accumulatetime = timer(this.accumulatetime); s.posKeepCooldown = timer(this.posKeepCooldown); s.kakariTimer = timer(this.kakariTimer); s.downhillTimer = timer(this.downhillTimer);
		s.activeTargetSpeedSkills = live(this.activeTargetSpeedSkills); s.activeCurrentSpeedSkills = live(this.activeCurrentSpeedSkills); s.activeAccelSkills = live(this.activeAccelSkills);
		s.modifiers = {...mods, targetSpeed: sum(mods.targetSpeed), currentSpeed: sum(mods.currentSpeed), accel: sum(mods.accel)};
		s.horse = {...this.horse}; s.hillStart = this.hillStart.slice(); s.hillEnd = this.hillEnd.slice(); s.activateCount = this.activateCount.slice();
		s.baseTargetSpeed = this.baseTargetSpeed.slice(); s.usedSkills = new Set(this.usedSkills); s.pendingRemoval = new Set(this.pendingRemoval);
		s.gorosiRng = Object.assign(Object.create(Object.getPrototypeOf(this.gorosiRng)), this.gorosiRng);
		s.pendingSkills = skills.slice(); s.wisCoef = wisCoef;
		if (pacer) s.pacer = pacer;
		if (this.pacer && this.pos < this.posKeepEnd) s.pacer = this.pacer.fork(this.pacer.pendingSkills, this.pacer.wisCoef, pacer);  // 位置保持結束後就不看領跑馬了
		return s;
	}

	initHills() {
		// note that slopes are not always sorted by start location in course_data.json
		// sometimes (?) they are sorted by hill type and then by start
		// require this here because the code relies on encountering them sequentially
		assert(CourseHelpers.isSortedByStart(this.course.slopes), 'slopes must be sorted by start location');

		this.nHills = this.course.slopes.length;
		this.hillStart = this.course.slopes.map(s => s.start).reverse();
		this.hillEnd = this.course.slopes.map(s => s.start + s.length).reverse();
		this.hillIdx = -1;

		// keep separate rng instances for each hill so that they don't affect each others' downhill procs
		// e.g. consider the case of having a single hillRng instance and a downhill speed skill procs. you'll spend less time on that hill and
		// therefore roll the hill rng fewer times, which will then affect the next hill, and this could cause the bashin gain for the downhill
		// speed skill to look larger or smaller than it actually is.
		this.hillRng = this.course.slopes.map(_ => new Rule30CARng(this.rng.int32(), this.rng.int32()));
		this.downhillTimer = this.getNewTimer();

		if (this.hillStart.length > 0 && this.hillStart[this.hillStart.length - 1] == 0) {
			this.hillIdx = 0;
			this.slopePer = this.course.slopes[0].slope;
			this.downhillTimer.t = 0;
			this.downhillCheck(this.hillRng[0].random());
			this.hillStart.pop();
		} else {
			this.slopePer = 0;
		}
	}

	getNewTimer(t: number = 0) {
		const tm = new Timer(t);
		this.timers.push(tm);
		return tm;
	}

	getMaxSpeed() {
		if (this.startDash) {
			// target speed can be below 0.85 * BaseSpeed for non-runners if there is a hill at the start of the course
			// in this case you actually don't exit start dash until your target speed is high enough to be over 0.85 * BaseSpeed
			return Math.min(this.targetSpeed, 0.85 * baseSpeed(this.course));
		} else  if (this.currentSpeed + this.modifiers.oneFrameAccel > this.targetSpeed) {
			return 9999.0;  // allow decelerating if targetSpeed drops
		} else {
			return this.targetSpeed;
		}
		// technically, there's a hard cap of 30m/s, but there's no way to actually hit that without implementing the Pace Up Ex position keep mode
	}

	step(dt: number) {
		// velocity verlet integration
		// do this half-step update of velocity (halfv) because during the start dash acceleration depends on velocity
		// (ie, velocity is given by the following system of differential equations)
		//
		// x′(t + Δt) = x′(t) + Δt * x′′(t + Δt)
		//               ⎧ baseAccel(horse) + accelSkillModifier + 24.0	if x′(t) < 0.85 * baseSpeed(course)
		// x′′(t + Δt) = ⎨
		//               ⎩ baseAccel(horse) + accelSkillModifier		if x′(t) ≥ 0.85 * baseSpeed(course)
		//
		// i dont actually know anything about numerical analysis but i saw this on the internet

		if (this.accumulatetime.t < this.startDelay) {
			const partialFrame = this.startDelay - this.accumulatetime.t;
			if (partialFrame < dt) {
				for (let i = 0; i < this.timers.length; ++i) this.timers[i].t += partialFrame;
				dt -= partialFrame;
			} else {
				// still must progress timers
				this.timers.forEach(tm => tm.t += dt);
				return;
			}
		}

		if (this.pos < this.posKeepEnd && this.pacer != null) {
			this.pacer.step(dt);
		}

		const halfv = Math.min(this.currentSpeed + 0.5 * dt * this.accel, this.getMaxSpeed());
		const displacement = halfv + this.modifiers.currentSpeed.acc + this.modifiers.currentSpeed.err;
		this.pos += displacement * dt;
		this.hp.tick(this, dt);
		for (let i = 0, ts = this.timers, n = ts.length; i < n; ++i) ts[i].t += dt;
		this.updateHills();
		this.updatePhase();
		this.processSkillActivations();
		this.updateKakari();
		this.updatePositionKeep();
		this.updateLastSpurtState();
		this.updateSyoubu();
		this.updateTargetSpeed();
		this.applyForces();
		this.currentSpeed = Math.min(halfv + 0.5 * dt * this.accel + this.modifiers.oneFrameAccel, this.getMaxSpeed());
		if (!this.startDash && this.currentSpeed < this.minSpeed) {
			this.currentSpeed = this.minSpeed;
		} else if (this.startDash && this.currentSpeed >= 0.85 * baseSpeed(this.course)) {
			this.startDash = false;
			this.modifiers.accel.add(-24.0);
		}
		this.modifiers.oneFrameAccel = 0.0;
	}

	updateKakari() {
		if (this.temptationCount == 0 && this.pos >= this.kakariStart) {
			this.isKakari = true;
			this.temptationCount = 1;
			this.kakariTimer.t = -this.kakariDuration;
			this.onSkillActivate(this, 'kakari', Perspective.Self);
		} else if (this.isKakari && this.kakariTimer.t >= 0) {
			this.isKakari = false;
			this.onSkillDeactivate(this, 'kakari', Perspective.Self);
		}
	}

	updatePositionKeepNonNige() {
		if (this.pos >= this.posKeepEnd) {
			this.isPaceDown = false;
			this.posKeepSpeedCoef = 1.0;
			this.updatePositionKeep = noop as any;
		} else if (this.isPaceDown) {
			if (
			   this.pacer.pos - this.pos > this.posKeepEffectExitDistance
			|| this.pos - this.posKeepEffectStart > this.sectionLength
			|| this.activeTargetSpeedSkills.length > 0
			|| this.activeCurrentSpeedSkills.length > 0
			|| this.isKakari
			) {
				this.isPaceDown = false;
				this.posKeepCooldown.t = -3.0;
				this.posKeepSpeedCoef = 1.0;
			}
		} else if (
			   this.pacer.pos - this.pos < this.posKeepMinThreshold
			&& this.activeTargetSpeedSkills.length == 0
			&& this.activeCurrentSpeedSkills.length == 0
			&& !this.isKakari
			&& this.posKeepCooldown.t >= 0
		) {
			this.isPaceDown = true;
			this.posKeepEffectStart = this.pos;
			const min = this.posKeepMinThreshold;
			const max = this.phase == 1 ? min + 0.5 * (this.posKeepMaxThreshold - min) : this.posKeepMaxThreshold;
			this.posKeepEffectExitDistance = min + this.paceEffectRng.random() * (max - min);
			this.posKeepSpeedCoef = this.phase == 1 ? 0.945 : 0.915;
		}
	}

	updateLastSpurtState() {
		if (this.isLastSpurt || this.phase < 2) return;
		if (this.lastSpurtTransition == -1) {
			const v = this.hp.getLastSpurtPair(this, this.lastSpurtSpeed, this.baseTargetSpeed[2]);
			this.lastSpurtTransition = v[0];
			this.lastSpurtSpeed = v[1];
		}
		if (this.pos >= this.lastSpurtTransition) {
			this.isLastSpurt = true;
		}
	}

	/** [攻略網] 持久力對決（スタミナ勝負）：超過 2100m、耐力（算上幹勁和綠技，超過 1200 的部分不減半）超過 1200，終盤跑到全力衝刺的最高速後，目標速度再提高，持續到終點 */
	updateSyoubu() {
		if (this.phase < 2 || this.currentSpeed < this.syoubuSpeed - 1e-6) return;
		this.syoubuSpeed = Infinity;
		if (this.horse.rawStamina > 1200) this.modifiers.targetSpeed.add(StaminaSyoubu.calcApproximateModifier(this.horse.rawStamina, this.course.distance));
	}

	updateTargetSpeed() {
		if (!this.hp.hasRemainingHp()) {
			this.targetSpeed = this.minSpeed;
		} else if (this.isLastSpurt) {
			this.targetSpeed = this.lastSpurtSpeed;
		} else {
			this.targetSpeed = this.baseTargetSpeed[this.phase] * this.posKeepSpeedCoef;
			this.targetSpeed += this.sectionModifier[Math.floor(this.pos / this.sectionLength)];
		}
		this.targetSpeed += this.modifiers.targetSpeed.acc + this.modifiers.targetSpeed.err;

		if (this.hillIdx != -1 && this.slopePer < 0) {
			// [攻略網] 原本每秒擲骰進入(智力×0.04%)/離開(20%)下坡模式；改成乘上長期處於該模式的機率，讓結果固定
			const enter = this.horse.wisdom * 0.0004;
			this.targetSpeed += (0.3 - this.slopePer / 100000.0) * enter / (enter + 0.2);
		} else if (this.hillIdx != -1 && this.slopePer > 0) {
			// recalculating this every frame is actually measurably faster than calculating the penalty for each slope ahead of time, somehow
			this.targetSpeed -= this.slopePer / 10000.0 * 200.0 / this.horse.power;
			this.targetSpeed = Math.max(this.targetSpeed, this.minSpeed);
		}
	}

	applyForces() {
		if (!this.hp.hasRemainingHp()) {
			this.accel = -1.2;
			return;
		}
		if (this.currentSpeed > this.targetSpeed) {
			this.accel = this.isPaceDown ? -0.5 : PhaseDeceleration[this.phase];
			return;
		}
		this.accel = this.baseAccel[+(this.slopePer > 0) * 3 + this.phase];
		this.accel += this.modifiers.accel.acc + this.modifiers.accel.err;
	}

	downhillCheck(roll: number) {
		return;  // [攻略網] 下坡模式改用期望值，見 updateTargetSpeed
		if (this.slopePer < 0 && roll < this.horse.wisdom * 0.0004) {
			this.onSkillActivate(this, 'downhill', Perspective.Self);
			this.isDownhillMode = true;
		}
	}

	updateHills() {
		if (this.hillIdx == -1 && this.hillStart.length > 0 && this.pos >= this.hillStart[this.hillStart.length - 1]) {
			this.hillIdx = this.nHills - this.hillStart.length;
			this.slopePer = this.course.slopes[this.hillIdx].slope;
			this.downhillTimer.t = 0;
			this.downhillCheck(this.hillRng[this.hillIdx].random());
			this.hillStart.pop();
		} else if (this.hillIdx != -1 && this.hillEnd.length > 0 && this.pos > this.hillEnd[this.hillEnd.length - 1]) {
			this.hillIdx = -1;
			this.slopePer = 0;
			this.hillEnd.pop();
			if (this.isDownhillMode) this.onSkillDeactivate(this, 'downhill', Perspective.Self);
			this.isDownhillMode = false;
		}
		if (this.downhillTimer.t >= 1.0 && this.hillIdx != -1) {
			const roll = this.hillRng[this.hillIdx].random();
			if (this.isDownhillMode && roll > 0.8) {
				this.onSkillDeactivate(this, 'downhill', Perspective.Self);
				this.isDownhillMode = false;
			} else if (!this.isDownhillMode) {
				this.downhillCheck(roll);
			}
			this.downhillTimer.t = 0.0;
		}
	}

	updatePhase() {
		// NB. there is actually a phase 3 which starts at 5/6 distance, but for purposes of
		// strategy phase modifiers, activate_count_end_after, etc it is the same as phase 2
		// and it's easier to treat them together, so cap phase at 2.
		if (this.pos >= this.nextPhaseTransition && this.phase < 2) {
			++this.phase;
			this.nextPhaseTransition = CourseHelpers.phaseStart(this.course.distance, this.phase + 1 as Phase);
			if (this.phase == 2) this.releasePower();
		}
	}

	/** [攻略網] 腳程十足（脚色十分）：力量超過 1200，進終盤時自動加速。前半累積的量當成一般狀況，持續約 3 秒 × 距離係數；不算搶領頭、焦躁的扣減 */
	releasePower() {
		if (this.horse.chargePower <= 1200) return;
		const modifier = Math.sqrt((this.horse.chargePower - 1200) * 130) * 0.001 * ChargePower.Strategy[this.course.distanceType][this.horse.strategy];
		this.modifiers.accel.add(modifier);
		this.activeAccelSkills.push({skillId: 'asitame', perspective: Perspective.Self, durationTimer: this.getNewTimer(-3.0 * ChargePower.Time[this.course.distanceType]), modifier});
	}

	processSkillActivations() {
		for (let i = this.activeTargetSpeedSkills.length; --i >= 0;) {
			const s = this.activeTargetSpeedSkills[i];
			if (s.durationTimer.t >= 0) {
				this.activeTargetSpeedSkills.splice(i,1);
				this.modifiers.targetSpeed.add(-s.modifier);
				this.onSkillDeactivate(this, s.skillId, s.perspective);
			}
		}
		for (let i = this.activeCurrentSpeedSkills.length; --i >= 0;) {
			const s = this.activeCurrentSpeedSkills[i];
			if (s.durationTimer.t >= 0) {
				this.activeCurrentSpeedSkills.splice(i,1);
				this.modifiers.currentSpeed.add(-s.modifier);
				if (s.naturalDeceleration) {
					this.modifiers.oneFrameAccel += s.modifier;
				}
				this.onSkillDeactivate(this, s.skillId, s.perspective);
			}
		}
		for (let i = this.activeAccelSkills.length; --i >= 0;) {
			const s = this.activeAccelSkills[i];
			if (s.durationTimer.t >= 0) {
				this.activeAccelSkills.splice(i,1);
				this.modifiers.accel.add(-s.modifier);
				this.onSkillDeactivate(this, s.skillId, s.perspective);
			}
		}
		let activateCountThisFrame = 0;
		for (let i = this.pendingSkills.length; --i >= 0;) {
			const s = this.pendingSkills[i];
			if (this.pos >= s.trigger.end || this.pendingRemoval.has(s.skillId)) {  // NB. `Region`s are half-open [start,end) intervals. If pos == end we are out of the trigger.
				// skill failed to activate
				// FIXME removing from pendingSkills here means that 564 will never pick a skill that already passed its chance to activate
				// (and failed) before 564 procced, which is wrong
				this.pendingSkills.splice(i,1);
				this.pendingRemoval.delete(s.skillId);
			} else if (this.pos >= s.trigger.start && s.extraCondition(this)) {
				this.activateSkill(s);
				this.pendingSkills.splice(i,1);
				// TODO i don't exactly like hardcoding these; perhaps need some isRealSkill property on `PendingSkill` or move these mechanics out
				// of RaceSolverBuilder and into RaceSolver
				if (s.skillId != 'asitame' && s.skillId != 'staminasyoubu') ++activateCountThisFrame;
			}
		}
		this.activateCountLastFrame = activateCountThisFrame;
	}

	activateSkill(s: PendingSkill) {
		// [攻略網] 智力加成：只有固有、進化、金技的提速效果；白技和繼承（rarity 1）沒有。引擎的 phase 只到 2，最終衝刺階段用位置判斷
		const up = this.wisCoef && s.rarity > 1 && s.perspective == Perspective.Self ? 1 + this.wisCoef * wisPhase(this.horse.strategy, this.pos / this.course.distance) : 1;
		// sort so that the ExtendEvolvedDuration effect always activates after other effects, since it shouldn't extend the duration of other
		// effects on the same skill
		s.effects.sort((a,b) => +(a.type == 42) - +(b.type == 42)).forEach(ef => {
			const scaledDuration = ef.baseDuration * (this.course.distance / 1000) *
				(s.rarity == SkillRarity.Evolution ? this.modifiers.specialSkillDurationScaling : 1);  // TODO should probably be awakened skills
				                                                                                       // and not just pinks
			switch (ef.type) {
			case SkillType.Noop:
				break;
			case SkillType.SpeedUp:
				this.horse.speed = Math.max(this.horse.speed + ef.modifier, 1);
				break;
			case SkillType.StaminaUp:
				this.horse.stamina = Math.max(this.horse.stamina + ef.modifier, 1);
				this.horse.rawStamina = Math.max(this.horse.rawStamina + ef.modifier, 1);
				break;
			case SkillType.PowerUp:
				this.horse.power = Math.max(this.horse.power + ef.modifier, 1);
				this.horse.chargePower += ef.modifier;
				break;
			case SkillType.GutsUp:
				this.horse.guts = Math.max(this.horse.guts + ef.modifier, 1);
				break;
			case SkillType.WisdomUp:
				this.horse.wisdom = Math.max(this.horse.wisdom + ef.modifier, 1);
				break;
			case SkillType.MultiplyStartDelay:
				this.startDelay *= ef.modifier;
				break;
			case SkillType.ExtendKakari:
				if (this.isKakari) this.kakariTimer.t -= ef.modifier;
				break;
			case SkillType.SetStartDelay:
				this.startDelay = ef.modifier;
				break;
			case SkillType.TargetSpeed:
				const ts = ef.modifier > 0 ? ef.modifier * up : ef.modifier;
				this.modifiers.targetSpeed.add(ts);
				this.activeTargetSpeedSkills.push({skillId: s.skillId, perspective: s.perspective, durationTimer: this.getNewTimer(-scaledDuration), modifier: ts});
				break;
			case SkillType.ModifyKakariChance:
				this.modifiers.kakariChance += ef.modifier / 100.0;
				break;
			case SkillType.Accel:
				this.modifiers.accel.add(ef.modifier);
				this.activeAccelSkills.push({skillId: s.skillId, perspective: s.perspective, durationTimer: this.getNewTimer(-scaledDuration), modifier: ef.modifier});
				break;
			case SkillType.CurrentSpeed:
			case SkillType.CurrentSpeedWithNaturalDeceleration:
				const cs = ef.modifier > 0 && ef.type == SkillType.CurrentSpeedWithNaturalDeceleration ? ef.modifier * up : ef.modifier;
				this.modifiers.currentSpeed.add(cs);
				this.activeCurrentSpeedSkills.push({
					skillId: s.skillId, perspective: s.perspective, durationTimer: this.getNewTimer(-scaledDuration), modifier: cs,
					naturalDeceleration: ef.type == SkillType.CurrentSpeedWithNaturalDeceleration
				});
				break;
			case SkillType.Recovery:
				if (s.perspective == Perspective.Self) ++this.activateCountHeal;
				this.hp.recover(ef.modifier);
				if (this.phase >= 2 && !this.isLastSpurt) {
					this.lastSpurtTransition = -1;  // reset
					this.updateLastSpurtState();
				}
				break;
			case SkillType.ActivateRandomGold:
				this.doActivateRandomGold(ef.modifier);
				break;
			case SkillType.ExtendEvolvedDuration:
				this.modifiers.specialSkillDurationScaling = ef.modifier;
				break;
			}
		});
		if (s.perspective == Perspective.Self) ++this.activateCount[this.phase];
		this.usedSkills.add(s.skillId);
		this.onSkillActivate(this, s.skillId, s.perspective);
	}

	doActivateRandomGold(ngolds: number) {
		const goldIndices = this.pendingSkills.reduce((acc, skill, i) => {
			if ((skill.rarity == SkillRarity.Gold || skill.rarity == SkillRarity.Evolution) && skill.effects.every(ef => ef.type > SkillType.WisdomUp)) acc.push(i);
			return acc;
		}, []);
		for (let i = goldIndices.length; --i >= 0;) {
			const j = this.gorosiRng.uniform(i + 1);
			[goldIndices[i], goldIndices[j]] = [goldIndices[j], goldIndices[i]];
		}
		for (let i = 0; i < Math.min(ngolds, goldIndices.length); ++i) {
			const s = this.pendingSkills[goldIndices[i]];
			this.activateSkill(s);
			// important: we can't actually remove this from pendingSkills directly, since this function runs inside the loop in
			// processSkillActivations. modifying the pendingSkills array here would mess up that loop. this function used to modify
			// the trigger on the skill itself to ensure it was before this.pos and force it to be cleaned up, but mutating the skill
			// is error-prone and undesirable since it means the same PendingSkill instance can't be used with multiple RaceSolvers.
			// instead, flag the skill later to be removed in processSkillActivations (either later in the loop that called us, or
			// the next time processSkillActivations is called).
			this.pendingRemoval.add(s.skillId);
		}
	}

	// deactivate any skills that haven't finished their durations yet (intended to be called at the end of a simulation, when a skill
	// might have activated towards the end of the race and the race finished before the skill's duration)
	cleanup() {
		const callDeactivateHook = (s: {skillId: string, perspective?: Perspective}) => { this.onSkillDeactivate(this, s.skillId, s.perspective); }
		this.activeTargetSpeedSkills.forEach(callDeactivateHook);
		this.activeCurrentSpeedSkills.forEach(callDeactivateHook);
		this.activeAccelSkills.forEach(callDeactivateHook);
		if (this.isDownhillMode) this.onSkillDeactivate(this, 'downhill', Perspective.Self);
	}
}
