// 單檔版：全部結果都在檔案裡，點下去只要解開那一條
import coursesJson from 'virtual:courses';
import { unpack } from './pack';
export const courses: any = coursesJson;
const got = (window as any).UMA, ids = Object.keys(got.skills);
export const info = async () => got.skills;
export const lazy = async (name: string) => got[name];
export const alts = async (id: string) => got.details[id];
export const load = (course: number, style: string, take: any) => take(unpack(got[course], style, ids), 1);
export const near = (_: number[]) => {};
