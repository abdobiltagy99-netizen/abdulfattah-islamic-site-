const crypto = require("crypto");
const PROJECT_ID = "abdulfattah-islamic";
const OWNER_EMAIL = "abdobiltagy99@gmail.com";
function b64url(value){return Buffer.from(value).toString("base64url");}
async function accessToken(sa){
 const now=Math.floor(Date.now()/1000);
 const header=b64url(JSON.stringify({alg:"RS256",typ:"JWT"}));
 const claim=b64url(JSON.stringify({iss:sa.client_email,scope:"https://www.googleapis.com/auth/firebase.messaging https://www.googleapis.com/auth/datastore",aud:"https://oauth2.googleapis.com/token",iat:now,exp:now+3600}));
 const input=header+"."+claim;
 const signer=crypto.createSign("RSA-SHA256");signer.update(input);signer.end();
 const assertion=input+"."+signer.sign(sa.private_key,"base64url");
 const form=new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion});
 const r=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:form});
 const j=await r.json();if(!r.ok||!j.access_token)throw new Error("تعذر اعتماد خدمة Firebase.");return j.access_token;
}
async function firestore(url,token,options={}){
 const r=await fetch(url,{...options,headers:{Authorization:"Bearer "+token,"Content-Type":"application/json",...(options.headers||{})}});
 const j=await r.json().catch(()=>({}));
 return {ok:r.ok,status:r.status,data:j};
}
function value(fields,key){const f=fields&&fields[key];return f&&(f.stringValue||f.timestampValue||f.integerValue)||null;}
module.exports=async function handler(req,res){
 res.setHeader("Cache-Control","no-store");
 if(req.method!=="POST"){res.status(405).json({error:"Method not allowed"});return;}
 try{
  const auth=String(req.headers.authorization||"");
  if(!auth.startsWith("Bearer ")){res.status(401).json({error:"يلزم تسجيل دخول المالك."});return;}
  const verify=await fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=AIzaSyC-vcmyQn-dH_NfdCMI-3-_NRM2-Ab3-eO4",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({idToken:auth.slice(7)})});
  const identity=await verify.json(),account=identity.users&&identity.users[0];
  if(!verify.ok||!account||String(account.email||"").toLowerCase()!==OWNER_EMAIL||account.emailVerified!==true){res.status(403).json({error:"هذه العملية متاحة لحساب المالك الموثّق فقط."});return;}
  const sections=Array.isArray(req.body&&req.body.sections)?req.body.sections:[];
  if(!sections.length||sections.length>100){res.status(400).json({error:"قائمة الأقسام غير صالحة."});return;}
  const clean=sections.map(x=>({id:String(x.id||"").trim(),name:String(x.name||"").trim().slice(0,90)}))
   .filter(x=>/^[a-z0-9][a-z0-9-]{0,79}$/i.test(x.id)&&x.name);
  if(!clean.length){res.status(400).json({error:"لم يتم العثور على أسماء أقسام صالحة."});return;}
  if(!process.env.FIREBASE_SERVICE_ACCOUNT_JSON){res.status(503).json({error:"إعداد خدمة الإشعارات غير مكتمل."});return;}
  const sa=JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON),token=await accessToken(sa);
  const base="https://firestore.googleapis.com/v1/projects/"+PROJECT_ID+"/databases/(default)/documents";
  const list=await firestore(base+"/publishedSections?pageSize=200",token);
  if(!list.ok)throw new Error("تعذر فحص الأقسام المسجلة.");
  const known=new Set((list.data.documents||[]).map(d=>(d.name||"").split("/").pop()));
  if(!known.size){
   for(const section of clean){
    const url=base+"/publishedSections/"+encodeURIComponent(section.id);
    await firestore(url,token,{method:"PATCH",body:JSON.stringify({fields:{id:{stringValue:section.id},name:{stringValue:section.name},createdAt:{timestampValue:new Date().toISOString()}}})});
   }
   res.status(200).json({announced:0,initialized:true});return;
  }
  const fresh=clean.filter(x=>!known.has(x.id));
  if(!fresh.length){res.status(200).json({announced:0});return;}
  const subList=await firestore(base+"/pushSubscriptions?pageSize=1000",token);
  if(!subList.ok)throw new Error("تعذر قراءة المشتركين.");
  const tokens=(subList.data.documents||[]).map(d=>d.fields&&d.fields.token&&d.fields.token.stringValue).filter(Boolean);
  let announced=0;
  for(const section of fresh){
   const createdAt=new Date().toISOString(),url="/#"+section.id;
   const save=await firestore(base+"/publishedSections/"+encodeURIComponent(section.id),token,{method:"PATCH",body:JSON.stringify({fields:{id:{stringValue:section.id},name:{stringValue:section.name},createdAt:{timestampValue:createdAt}}})});
   if(!save.ok)throw new Error("تعذر تسجيل القسم الجديد.");
   const title="قسم جديد",body="تمت إضافة قسم جديد إلى الرواق: "+section.name;
   let sent=0,failed=0;
   for(let i=0;i<tokens.length;i+=400){
    const results=await Promise.all(tokens.slice(i,i+400).map(async t=>{
     const r=await fetch("https://fcm.googleapis.com/v1/projects/"+PROJECT_ID+"/messages:send",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({message:{token:t,data:{title,body,url},webpush:{headers:{Urgency:"normal"}}}})});
     return r.ok;
    }));
    sent+=results.filter(Boolean).length;failed+=results.filter(x=>!x).length;
   }
   const history=await firestore(base+"/notificationHistory?documentId="+crypto.randomUUID(),token,{method:"POST",body:JSON.stringify({fields:{title:{stringValue:title},body:{stringValue:body},url:{stringValue:url},sent:{integerValue:String(sent)},total:{integerValue:String(tokens.length)},createdAt:{timestampValue:createdAt},kind:{stringValue:"new-section"}}})});
   if(!history.ok)throw new Error("تم إرسال إشعار القسم لكن تعذر حفظه في القائمة.");
   announced++;
  }
  res.status(200).json({announced});
 }catch(e){res.status(500).json({error:e.message||"تعذر فحص الأقسام الجديدة."});}
};
