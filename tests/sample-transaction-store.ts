import assert from "node:assert/strict";
import { FieldValue } from "firebase-admin/firestore";

type Data = Record<string,any>;
class Ref {
  constructor(readonly path:string,readonly filters:[string,unknown][]=[],readonly count=Infinity,readonly query=false){}
  where(field:string,op:string,value:unknown){assert.equal(op,"==");return new Ref(this.path,[...this.filters,[field,value]],this.count,true);}
  limit(count:number){return new Ref(this.path,this.filters,count,true);}
}
// Exercise the callable's transaction body and storage paths. The emulator suite checks real Firestore semantics.
export function memoryStore(){
  const rows=new Map<string,Data>(), counts:number[]=[];
  const doc=(path:string)=>new Ref(path);
  const snapshot=(ref:Ref)=>({ref,id:ref.path.split("/").at(-1),exists:rows.has(ref.path),data:()=>rows.get(ref.path)});
  return {rows,counts,doc,collection:(path:string)=>new Ref(path,[],Infinity,true),async runTransaction(fn:Function){
    const pending:(()=>void)[]=[];
    const result=await fn({
      get:(ref:Ref)=>{
        assert.equal(pending.length,0,"transaction reads precede writes");
        if(!ref.query)return snapshot(ref);
        const docs=[...rows.keys()].filter(p=>p.slice(0,p.lastIndexOf("/"))===ref.path && ref.filters.every(([key,v])=>rows.get(p)?.[key]===v)).slice(0,ref.count).map(p=>snapshot(doc(p)));
        return {docs,empty:docs.length===0,size:docs.length};
      },
      set:(ref:Ref,data:Data,options?:{merge:boolean})=>pending.push(()=>rows.set(ref.path,options?.merge?{...rows.get(ref.path),...data}:data)),
      // إسطبلي: حذف حقل واحد (FieldValue.delete) يزيله من الوثيقة كما تفعل قاعدة البيانات.
      update:(ref:Ref,data:Data)=>pending.push(()=>{
        assert.ok(rows.has(ref.path));
        const next:Data={...rows.get(ref.path),...data};
        for(const [field,value] of Object.entries(data)) if(value instanceof FieldValue && value.isEqual(FieldValue.delete())) delete next[field];
        rows.set(ref.path,next);
      }),
      delete:(ref:Ref)=>pending.push(()=>rows.delete(ref.path))
    });
    assert.ok(pending.length<=350);counts.push(pending.length);pending.forEach(write=>write());
    return result;
  }};
}
