// [攻略網] 瀏覽器沒有 node:assert，用這個代替
export function assert(cond: any, msg?: string): asserts cond {
	if (!cond) throw new Error(msg || 'assertion failed');
}
