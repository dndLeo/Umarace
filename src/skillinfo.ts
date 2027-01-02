// 把 data/skills.json 整理成畫面要的兩份：清單用的精簡資料、點開才需要的條件與效果
const terms = (s: any): string[][] => s.raw.flatMap(([pre, cond]: string[]) => cond.split('@').map(c => [...c.split('&'), ...(pre && !pre.includes('@') ? pre.split('&') : [])]));
// 季節／天候／場地／時段條件；有任何一條路不需要這些前提就不用標
function envOf(s: any) {
	const b = terms(s).map(c => c.flatMap(t => { const m = /^(season|weather|ground_condition|time)(==|!=|>=|<=)(\d+)$/.exec(t); return m ? [[m[1], m[2], +m[3]]] : []; }));
	return b.length && b.every(x => x.length) ? b : undefined;
}
// 名次條件：[最前, 最後, 最前%, 最後%]，實際名次依出賽匹數換算（src/fits.ts）。% 帶 .5 的是「不含」：>50 記成 50.5，<80 記成 79.5
function rankOf(s: any) {
	const b = terms(s).map(c => {
		const r = [1, 99, 0, 100]; let hit = false;
		for (const t of c) {
			const m = /^(order|order_rate)(==|>=|<=|>|<)(\d+)$/.exec(t); if (!m) continue;
			hit = true;
			const o = m[1] == 'order' ? 0 : 2, v = +m[3];
			if (m[2] == '==') r[o] = r[o + 1] = v; else if (m[2] == '>=') r[o] = Math.max(r[o], v); else if (m[2] == '<=') r[o + 1] = Math.min(r[o + 1], v);
			else if (m[2] == '>') r[o] = Math.max(r[o], v + (o ? 0.5 : 1)); else r[o + 1] = Math.min(r[o + 1], v - (o ? 0.5 : 1));
		}
		return hit ? r : null;
	});
	return b.length && b.every(Boolean) ? b : undefined;
}
export function infoOf(skills: any, prepared: any) {
	const out: any = {};
	for (const id in prepared) {
		const s = skills[id], ts = new Set(s.alternatives.flatMap((a: any) => a.effects.map((e: any) => e.type)));
		const sp = ts.has(27) || ts.has(21) || ts.has(22), ac = ts.has(31);
		out[id] = { name: s.name, cat: prepared[id].debuff ? 'debuff' : s.cat, sp: s.sp, eff: sp && ac ? 'both' : sp ? 'speed' : ac ? 'accel' : 'stat', ...prepared[id], env: envOf(s), rank: rankOf(s), ...(s.alternatives.some((a: any) => a.effects.some((e: any) => e.target != 1 && e.modifier < 0)) ? { hurts: true } : {}) };
	}
	return out;
}
// s.raw 是核心改寫條件前留下的原式
export const altsOf = (s: any) => s.alternatives.map((a: any, i: number) => ({ pre: s.raw[i][0], cond: s.raw[i][1], baseDuration: a.baseDuration, effects: a.effects }));
