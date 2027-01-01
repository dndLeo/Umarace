/** 顯示用的技能名稱：固有後面標是哪匹馬自帶的。「繼承進化」只有當父母才拿得到，直接寫成要放哪裡。mark＝另外要標的字 */
export function titleOf(s: { name: string, who?: string }, mark = '') {
	const up = s.name.endsWith('（繼承進化）'), low = s.name.endsWith('（繼承未進化）'), tail = [s.who, up ? '要當父母' : low ? '當祖父母' : mark].filter(Boolean).join('・');
	return (up || low ? s.name.split('（')[0] : s.name) + (tail ? `（${tail}）` : '');
}
