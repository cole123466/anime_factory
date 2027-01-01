export type NodeId = string & { readonly __brand:'NodeId' };
export type NodeKind = 'text'|'image'|'video'|'audio'|'agent'|'director3d'|'timeline';
export interface Position { readonly x:number; readonly y:number }
export interface CanvasNode { readonly id:NodeId; readonly kind:NodeKind; readonly title:string; readonly position:Position; readonly selected:boolean }
export interface Connection { readonly id:string; readonly from:NodeId; readonly to:NodeId; readonly referencing:boolean }
export type CanvasEvent = {type:'NodeMoved';id:NodeId;to:Position} | {type:'NodeSelected';id:NodeId} | {type:'NodesBoxSelected';ids:NodeId[]} | {type:'ConnectionToggled';id:string;referencing:boolean};
export * from './drag.ts';
export interface CanvasRepository { load(projectId:string):Promise<{nodes:CanvasNode[];connections:Connection[]}>; save(projectId:string,nodes:CanvasNode[],connections:Connection[]):Promise<void> }
