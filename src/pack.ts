// 一條賽道的結果壓成一小段文字（約 17KB，原本 90KB）。技能順序＝技能清單的順序。
import { deflateSync, inflateSync } from 'fflate';
export const KEYS = ['nige', 'senkou', 'sasi', 'oikomi', 'oonige'];
// 每種跑法四串數字（平均、最差－平均、最好－平均、智力係數每多 1 多幾身，單位 0.01 身）；高低位元組分開放比較好壓
export function pack(result: any, ids: string[]): string {
	const n = ids.length, a = new Int16Array(n * 4 * KEYS.length);
	KEYS.forEach((st, s) => ids.forEach((id, j) => {
		const v = result[st][id]; if (!v) return;
		const [b, lo, hi] = [v[0], v[1] ?? v[0], v[2] ?? v[0]].map(x => Math.round(x * 100)), o = s * 4 * n + j;
		a[o] = b; a[o + n] = lo - b; a[o + 2 * n] = hi - b; a[o + 3 * n] = Math.round((v[3] ?? 0) * 100);
	}));
	const m = a.length, u = new Uint8Array(m * 2);
	a.forEach((x, i) => { u[i] = x & 255; u[m + i] = x >> 8 & 255; });
	let s = ''; for (const c of deflateSync(u, { level: 9 })) s += String.fromCharCode(c);
	return btoa(s);
}
export function unpack(text: string, style: string, ids: string[]): [string, { b: number, lo: number, hi: number, x?: number }][] {
	const u = inflateSync(Uint8Array.from(atob(text), c => c.charCodeAt(0))), m = u.length / 2, n = ids.length, o = KEYS.indexOf(style) * 4 * n;
	const at = (i: number) => (u[i] | u[m + i] << 8) << 16 >> 16, out: any[] = [];
	for (let j = 0; j < n; ++j) {
		const b = at(o + j), lo = b + at(o + n + j), hi = b + at(o + 2 * n + j), x = at(o + 3 * n + j);
		if (b || lo || hi) out.push([ids[j], { b: b / 100, lo: lo / 100, hi: hi / 100, ...(x ? { x: x / 100 } : {}) }]);
	}
	return out;
}
