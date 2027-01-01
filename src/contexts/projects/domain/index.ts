export interface Project { readonly id:string; readonly name:string; readonly updatedAt:string; readonly coverUrl?:string }
export type ProjectsEvent = {type:'ProjectCreated';id:string} | {type:'ProjectRenamed';id:string;name:string};
export interface ProjectsRepository { list():Promise<Project[]>; create(name:string):Promise<Project> }
