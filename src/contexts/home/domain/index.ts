export type EntryIntent = 'new-canvas'|'director3d'|'script'|'character'|'storyboard'|'skills';
export interface HomeEntry { readonly intent:EntryIntent; readonly label:string }
export type HomeEvent = {type:'EntryChosen';intent:EntryIntent};
export interface HomeRepository { entries():Promise<HomeEntry[]> }
