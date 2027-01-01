// 智力超過 1200 時，固有、進化、金技的提速效果會變大（台服 2026/12/27 起）。
// 公式來源：Race Mechanics 公式整理的「Wiz Limit Break Buff」。實際效果 ＝ 技能提速 ×（1＋係數 × 腳質階段值）
/** 身距表預設的智力；無人島劇本的上限 */
export const WIS = 1300;
/** 智力（面板值）換成係數。看的是乘上幹勁後超過 1200 多少，每 20 一階，不足一階算到下一階 */
export function wisCoef(wis: number, mood = 1.04) {
	const n = Math.ceil((Math.floor(wis * mood + 1e-6) - 1200 - 1) / 20), over = 1 + n * 20;
	if (n <= 0) return 0;
	return Math.round(100 * (n <= 10 ? n * 0.02 : n <= 20 ? 0.2 + (n - 10) * 0.06 : n <= 40 ? 0.8 + (n - 20) * 0.01 : 1 + Math.min(12, Math.ceil((over - 801) / 100)) * 0.01)) / 100;
}
// 逃、先、差、追（大逃比照逃）：序盤、中盤、終盤、最終衝刺
const PHASE = [[], [0.26, 0.23, 0.19, 0.16], [0.21, 0.21, 0.21, 0.21], [0.19, 0.18, 0.23, 0.24], [0.15, 0.17, 0.25, 0.27], [0.26, 0.23, 0.19, 0.16]];
/** rate＝跑完幾成 */
export const wisPhase = (strategy: number, rate: number) => PHASE[strategy][rate < 1 / 6 ? 0 : rate < 2 / 3 ? 1 : rate < 5 / 6 ? 2 : 3];
/** 換成別的智力時的身距。x＝係數每多 1 會多幾身（預先算好） */
export function atWis<T extends { b: number, lo: number, hi: number, x?: number }>(r: T, wis: number): T {
	if (!r.x || wis == WIS || !r.b) return r;
	const k = 1 + (wisCoef(wis) - wisCoef(WIS)) * r.x / r.b;
	return { ...r, b: r.b * k, lo: r.lo * k, hi: r.hi * k };
}
