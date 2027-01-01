// 把發動條件／效果翻成看得懂的中文
const STYLE = ['', '領頭', '前列', '居中', '後追'], DIST = ['', '短距離', '一哩', '中距離', '長距離'];
const PHASE = ['序盤', '中盤', '終盤', '最終衝刺'], SEASON = ['', '春', '夏', '秋', '冬', '春（櫻）'];
const WEATHER = ['', '晴', '陰', '雨', '雪'], GROUND = ['', '良', '稍差', '差', '極差'], TIME = ['', '早上', '白天', '傍晚', '夜晚'];
export const VENUE: {[id: number]: string} = {
	10001: '札幌', 10002: '函館', 10003: '新潟', 10004: '福島', 10005: '中山', 10006: '東京', 10007: '中京', 10008: '京都', 10009: '阪神', 10010: '小倉',
	10101: '大井', 10103: '川崎', 10104: '船橋', 10105: '盛岡', 10201: '隆尚', 10202: '聖雅尼塔公園', 10203: '德爾瑪'
};
const OP: {[o: string]: string} = { '==': '＝', '!=': '≠', '>=': '≥', '<=': '≤', '>': '＞', '<': '＜' };
type F = (v: number, op: string) => string;
const is = (yes: string, no = '非' + yes): F => (v, op) => (op == '==') == (v != 0) ? yes : no;
const of = (list: string[], pre = '', post = ''): F => (v, op) => (op == '!=' ? '非' : '') + pre + (list[v] ?? v) + post + (op == '>=' ? '以後' : op == '<=' ? '以前' : op == '<' ? '之前' : op == '>' ? '之後' : '');
const num = (label: string, unit = ''): F => (v, op) => `${label}${OP[op]}${v}${unit}`;
const T: {[k: string]: F} = {
	always: () => '無條件', running_style: of(STYLE, '跑法'), distance_type: of(DIST), ground_type: of(['', '草地', '沙地']), rotation: of(['', '順時針', '逆時針', '', '直線賽道']),
	track_id: (v, op) => (op == '!=' ? '非' : '') + (VENUE[v] || v) + '賽場', course_distance: num('賽程', 'm'), is_basis_distance: is('主要距離（400m 倍數）', '非主要距離'),
	is_dirtgrade: is('交流重賞賽場'), is_tight_track: is('急彎賽道'), is_abroad: is('海外賽場'), corner_count: num('彎道數'),
	phase: of(PHASE), phase_random: of(PHASE, '', '隨機位置'), phase_firsthalf: of(PHASE, '', '前半'), phase_laterhalf: of(PHASE, '', '後半'), phase_firsthalf_random: of(PHASE, '', '前半隨機'),
	phase_laterhalf_random: of(PHASE, '', '後半隨機'), phase_firstquarter: of(PHASE, '', '前 1/4'), phase_firstquarter_random: of(PHASE, '', '前 1/4 隨機'), phase_corner_random: of(PHASE, '', '的彎道隨機'),
	phase_straight_random: of(PHASE, '', '的直線隨機'), phase_first_half_straight_random: of(PHASE, '', '前半直線隨機'), phase_latter_half_straight_random: of(PHASE, '', '後半直線隨機'),
	distance_rate: (v, op) => `跑完 ${v}% ${op[0] == '>' ? '之後' : '之前'}`, distance_rate_after_random: v => `跑完 ${v}% 之後隨機`, remain_distance: (v, op) => `剩餘距離${OP[op]}${v}m`, furlong: v => `第 ${v} 個 200m`,
	corner: (v, op) => v == 0 ? (op == '!=' ? '彎道' : '非彎道') : (op == '!=' ? '非' : '') + `第 ${v} 彎道`, corner_random: v => `第 ${v} 彎道隨機`, all_corner_random: () => '任一彎道隨機', is_finalcorner: is('最終彎道以後', '最終彎道前'),
	is_finalcorner_laterhalf: () => '最終彎道後半', is_finalcorner_random: () => '最終彎道隨機', straight_random: () => '任一直線隨機', last_straight_random: () => '最終直線隨機', is_last_straight: () => '最終直線', is_last_straight_onetime: () => '剛進最終直線',
	straight_front_type: of(['', '正面看台', '對面'], '', '直線'), slope: of(['平地', '上坡', '下坡']), up_slope_random: () => '上坡隨機', up_slope_random_later_half: () => '上坡後半隨機', down_slope_random: () => '下坡隨機',
	is_lastspurt: () => '最終衝刺中', lastspurt: v => ['', '較晚進入衝刺', '以最佳狀態衝刺', '無法衝刺'][v], accumulatetime: num('開賽經過', '秒'), run_at_full_speed_random: () => '全速奔跑時隨機',
	order: (v, op) => op == '==' ? `第 ${v} 名` : `名次${OP[op]}${v}`, order_rate: (v, op) => op[0] == '<' ? `名次在前 ${v}%` : `名次在 ${v}% 之後`,
	change_order_onetime: (v, op) => op[0] == '<' ? '超越對手時' : '被超越時', change_order_up_middle: num('中盤超越次數'), change_order_up_end_after: num('終盤超越次數'), change_order_up_finalcorner_after: num('最終彎道後超越次數'),
	is_overtake: is('正要超越前方'), overtake_target_time: num('被後方追趕', '秒'), overtake_target_no_order_up_time: num('緊追前方未超越', '秒'), bashin_diff_infront: num('與前一名差距', '身'), bashin_diff_behind: num('與後一名差距', '身'),
	distance_diff_top: num('距第一名', 'm'), distance_diff_top_float: (v, op) => `距第一名${OP[op]}${v / 10}m`, distance_diff_rate: num('在馬群中的前後位置', '%'), near_count: num('附近對手', '人'), near_infront_count: num('前方附近對手', '人'),
	infront_near_lane_time: num('前方近處有對手', '秒'), behind_near_lane_time: num('後方近處有對手', '秒'), behind_near_lane_time_set1: num('後方近處有對手', '秒'), is_surrounded: () => '被包圍', is_behind_in: is('前方內側有對手'),
	blocked_front: is('前方被擋'), blocked_front_continuetime: num('前方被擋', '秒'), blocked_side_continuetime: num('側面被擋', '秒'), blocked_all_continuetime: num('前側皆被擋', '秒'), is_move_lane: v => v == 1 ? '向內移動' : '向外移動', lane_type: of(['最內', '內側', '中間', '外側']),
	compete_fight_count: () => '最終直線與對手並排競爭', visiblehorse: num('視野內對手', '人'), same_skill_horse_count: num('持有同技能人數'), is_exist_skill_id: () => '場上有人持有指定技能', running_style_count_same: num('同跑法人數'), running_style_count_same_rate: num('同跑法比例', '%'),
	running_style_equal_popularity_one: is('與第 1 人氣同跑法'), running_style_count_nige_otherself: () => '有領頭對手', running_style_count_senko_otherself: () => '有前列對手', running_style_count_sashi_otherself: () => '有居中對手', running_style_count_oikomi_otherself: () => '有後追對手',
	is_other_character_activate_advantage_skill: () => '對手發動增益技能時', temptation_count: num('焦躁次數'), is_temptation: is('焦躁中', '未焦躁'), is_badstart: is('出遲', '未出遲'), hp_per: num('剩餘體力', '%'),
	activate_count_all: num('累計發動技能', '個'), activate_count_start: num('序盤已發動', '個'), activate_count_middle: num('中盤已發動', '個'), activate_count_end_after: num('終盤已發動', '個'), activate_count_later_half: num('後半已發動', '個'), activate_count_heal: num('已發動回復技', '個'), activate_count_all_team: num('全隊已發動', '個'),
	is_activate_any_skill: () => '其他技能發動時', is_activate_other_skill_detail: v => `本技能第${v == 2 ? '二' : '一'}段發動後`, is_activate_heal_skill: () => '回復技發動時', is_used_skill_id: () => '已發動指定技能',
	base_speed: num('速度'), base_stamina: num('耐力'), base_power: num('力量'), base_guts: num('意志力'), base_wiz: num('智力'), season: of(SEASON, '', '季'), weather: of(WEATHER, '天候'), ground_condition: of(GROUND, '場地'), time: of(TIME),
	popularity: num('人氣'), post_number: num('閘位'), random_lot: v => `${v}% 機率`, grade: v => v == 100 ? 'G1' : `等級 ${v}`, motivation: num('幹勁'), fan_count: num('粉絲數'), succession_skill_count: num('繼承技能數'), is_goodstart: () => '起跑順利', is_run_at_full_speed: () => '全速衝刺發動時', is_used_skill_id_with_detail_one: () => '已發動指定技能', is_popularity_top_character_activate_advantage_skill: () => '第 1 人氣發動技能時', activate_count_param_skill: num('能力技已發動', '個')
};
export function condText(raw: string) {
	if (!raw) return '';
	const ors = raw.split('@').map(c => c.split('&').map(t => {
		const m = /^([a-z_0-9]+)(==|!=|>=|<=|>|<)(-?\d+)$/.exec(t);
		const o = m && /^order_rate_(in|out)(\d+)_continue$/.exec(m[1]);
		if (o) return o[1] == 'in' ? `持續在前 ${o[2]}%` : `持續在 ${o[2]}% 之後`;
		if (m && m[1] == 'is_exist_chara_id') return '特定賽馬娘在場';
		return m ? (T[m[1]] ? T[m[1]](+m[3], m[2]) : m[1].includes('temptation') ? '有對手焦躁' : t) : t;
	}));
	// 各分支共同的條件提出來，避免重複一長串
	if (ors.length > 1) {
		const same = ors[0].filter(x => ors.every(o => o.includes(x)));
		const rest = ors.map(o => o.filter(x => !same.includes(x)).join('・')).filter(Boolean);
		return [...same, rest.length ? rest.join(' 或 ') : ''].filter(Boolean).join('・');
	}
	return ors[0].join('・');
}
const sign = (x: number) => (x > 0 ? '+' : '−') + Math.abs(x).toString();
export function effText(a: any, dist: number) {
	const E: {[t: number]: (m: number) => string} = {
		1: m => `速度 ${sign(m)}`, 2: m => `耐力 ${sign(m)}`, 3: m => `力量 ${sign(m)}`, 4: m => `意志力 ${sign(m)}`, 5: m => `智力 ${sign(m)}`, 9: m => `體力 ${sign(+(m * 100).toFixed(2))}%`,
		10: m => `起跑延遲 ×${m}`, 14: m => `起跑延遲 ${m} 秒`, 21: m => `當前速度 ${sign(m)} m/s`, 22: m => `當前速度 ${sign(m)} m/s`, 27: m => `目標速度 ${sign(m)} m/s`, 31: m => `加速度 ${sign(m)} m/s²`
	};
	const parts = a.effects.filter((e: any) => E[e.type]).map((e: any) => (e.target != 1 ? '對手' : '') + E[e.type](e.modifier / 10000));
	if (!parts.length) return '其他效果（不影響速度）';
	return parts.join('、') + (a.baseDuration >= 1e8 ? '，持續到終點' : a.baseDuration > 0 ? `，持續 ${+(a.baseDuration / 10000 * dist / 1000).toFixed(2)} 秒` : '');
}
