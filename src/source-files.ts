import coursesJson from 'virtual:courses';
import { unpack } from './pack';
export const courses: any = coursesJson;
declare const VERSION: string;
// 用 <script> 而不是 fetch：雙擊開檔案(file://)也讀得到，網站上也能被瀏覽器快取
const got: {[name: string]: any} = (window as any).UMA = {}, wait: {[name: string]: Promise<any>} = {};
function file(name: string): Promise<any> {
	return wait[name] ||= new Promise((ok, fail) => {
		const s = document.createElement('script');
		s.src = `data/${name}.js?v=${VERSION}`;
		s.onload = () => { s.remove(); ok(got[name]); };
		s.onerror = () => { s.remove(); delete wait[name]; fail(new Error('讀不到 ' + name)); };
		document.head.append(s);
	});
}
export const info = () => file('skills');
/** 技能配置推薦要的資料（planner）和試算程式（odds），開那一頁才讀 */
export const lazy = (name: string) => file(name);
export const alts = (id: string) => file('details').then(d => d[id]);
export const load = (course: number, style: string, take: any) =>
	Promise.all([file('' + course), info()]).then(([text, skills]) => take(unpack(text, style, Object.keys(skills)), 1));
/** 先把可能會點的賽道抓下來，點的時候就不用等網路 */
export function near(list: number[]) { list.forEach(c => file('' + c).catch(() => {})); }
