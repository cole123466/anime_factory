export type ConfirmMode = 'ask'|'auto'|'plan';
export interface AgentSession { readonly id:string; readonly confirmMode:ConfirmMode; readonly skillId?:string }
export type AgentEvent = {type:'SuggestionPicked';text:string} | {type:'SkillInvoked';skillId:string} | {type:'MaterialMentioned';materialId:string};
export interface AgentRepository { history():Promise<AgentSession[]> }
