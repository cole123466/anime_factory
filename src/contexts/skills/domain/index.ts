export interface Skill { readonly id:string; readonly title:string; readonly version:string; readonly author:string; readonly usageCount:number }
export type SkillRunStatus = 'pending'|'running'|'completed';
export type SkillsEvent = {type:'SkillUsed';skillId:string} | {type:'SkillFavorited';skillId:string};
export interface SkillsRepository { list(category?:string):Promise<Skill[]> }
