import { Icon, type IconName } from '@/shared/icons/Icon';
import { CanvasDemo } from '@/contexts/canvas/presentation/CanvasDemo';
const entries:{icon:IconName;label:string;sub:string}[]=[
 {icon:'plus',label:'新建画布',sub:'从空白节点开始'},
 {icon:'director',label:'3D 预演台',sub:'人物 · 机位 · 灯光'},
 {icon:'text',label:'创作剧本',sub:'大纲到完整剧本'},
 {icon:'person',label:'设计角色',sub:'设定板成图'},
 {icon:'image',label:'拆分分镜',sub:'提示词与方案'},
 {icon:'workshop',label:'技能广场',sub:'复用工作流'},
];
export function HomePage(){
 return <main style={{maxWidth:1100,margin:'0 auto',padding:'48px 24px'}}>
  <header style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
   <strong style={{fontSize:20}}>造梦间</strong>
   <span style={{color:'var(--muted)',display:'flex',gap:6,alignItems:'center'}}><Icon name="points" size={16}/>积分反馈保留</span>
  </header>
  <h1 style={{fontSize:40,margin:'56px 0 8px'}}>把想法拖成一张画布</h1>
  <p style={{color:'var(--muted)',margin:'0 0 28px'}}>DDD 迁移骨架：每轮 loop 一个垂直切片，对照原型直逼 95%。</p>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(160px,1fr))',gap:12,marginBottom:28}}>
   {entries.map(e=><button key={e.label} style={{textAlign:'left',background:'var(--surface)',border:'1px solid var(--border)',borderRadius:16,color:'var(--text)',padding:18,cursor:'pointer'}}>
    <Icon name={e.icon} size={24}/><div style={{marginTop:12,fontWeight:600}}>{e.label}</div>
    <div style={{color:'var(--muted)',fontSize:13,marginTop:4}}>{e.sub}</div></button>)}
  </div>
  <CanvasDemo/>
 </main>;
}
