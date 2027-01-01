export type JobStatus = 'idle'|'queued'|'generating'|'completed'|'failed'|'cancelled';
export interface ModelRef { readonly id:string; readonly kind:'image'|'video'|'audio' }
export interface CostEstimate { readonly points:number|null } // points=null 仅为参数变更后重算占位（显示 -）；空提示词成本照常显示数值（2027-01-01 实测）
export interface GenerationJob { readonly id:string; readonly model:ModelRef; readonly status:JobStatus; readonly progress:number; readonly cost:CostEstimate }
export type GenerationEvent = {type:'JobQueued';id:string} | {type:'JobProgressed';id:string;progress:number} | {type:'JobCompleted';id:string} | {type:'JobFailed';id:string;reason:string};
const NEXT: Record<JobStatus,JobStatus[]> = { idle:['queued'], queued:['generating','cancelled','failed'], generating:['completed','failed','cancelled'], completed:[], failed:['queued'], cancelled:['queued'] };
export function canTransition(from:JobStatus,to:JobStatus){ return NEXT[from].includes(to); }
export interface GenerationRepository { estimate(model:ModelRef,params:Record<string,unknown>):Promise<CostEstimate> }
export * from './cost.ts';
