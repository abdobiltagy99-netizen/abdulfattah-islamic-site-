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
module.exports=async function handler(req,res){
 res.setHeader("Cache-Control","no-store");
 if(req.method!=="POST"&&req.method!=="GET"){res.status(405).json({error:"Method not allowed"});return;}
 try{
  const auth=String(req.headers.authorization||"");
  if(!auth.startsWith("Bearer ")){res.status(401).json({error:"يلزم تسجيل الدخول بحساب المالك."});return;}
  const idToken=auth.slice(7);
  const verify=await fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key="+"AIzaSyC-vcmyQn-dH_NfdCMI3-_NRM2-Ab3-eO4",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({idToken})});
  const identity=await verify.json(),account=identity.users&&identity.users[0];
  if(!verify.ok||!account||String(account.email||"").toLowerCase()!==OWNER_EMAIL||account.emailVerified!==true){res.status(403).json({error:"الإرسال متاح لحساب المالك الموثّق فقط."});return;}
  if(!process.env.FIREBASE_SERVICE_ACCOUNT_JSON){res.status(503).json({error:"إعداد الإرسال الآمن غير مكتمل على Vercel."});return;}
  const sa=JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
  if(!sa.client_email||!sa.private_key)throw new Error("ملف حساب خدمة Firebase ناقص client_email أو private_key.");
  if(sa.project_id&&sa.project_id!==PROJECT_ID)throw new Error("حساب الخدمة تابع لمشروع Firebase مختلف عن مشروع الموقع.");
  const token=await accessToken(sa);
  const historyBase="https://firestore.googleapis.com/v1/projects/"+PROJECT_ID+"/databases/(default)/documents/notificationHistory";
  if(req.method==="GET"){
   const items=[];let historyPage="";
   do{
    const u=new URL(historyBase);u.searchParams.set("pageSize","100");if(historyPage)u.searchParams.set("pageToken",historyPage);
    const r=await fetch(u,{headers:{Authorization:"Bearer "+token}});const j=await r.json();
    if(!r.ok)throw new Error("تعذر قراءة سجل الإشعارات من Firestore.");
    items.push(...(j.documents||[]).map(d=>{const f=d.fields||{},v=k=>f[k]&&Object.values(f[k])[0];return {id:(d.name||"").split("/").pop(),title:v("title")||"",body:v("body")||"",sent:Number(v("sent")||0),total:Number(v("total")||0),createdAt:v("createdAt")||d.createTime||d.updateTime||null};}));
    historyPage=j.nextPageToken||"";
   }while(historyPage);
   items.sort((x,y)=>(Date.parse(y.createdAt||"")||0)-(Date.parse(x.createdAt||"")||0));
   res.status(200).json({items:items.slice(0,100)});return;
  }
  const title=String(req.body&&req.body.title||"").trim().slice(0,90),body=String(req.body&&req.body.body||"").trim().slice(0,240);
  if(!title||!body){res.status(400).json({error:"العنوان والنص مطلوبان."});return;}
  const docs=[];let pageToken="";
  do{
   const u=new URL("https://firestore.googleapis.com/v1/projects/"+PROJECT_ID+"/databases/(default)/documents/pushSubscriptions");
   u.searchParams.set("pageSize","1000");if(pageToken)u.searchParams.set("pageToken",pageToken);
   const r=await fetch(u,{headers:{Authorization:"Bearer "+token}});const j=await r.json();
   if(!r.ok)throw new Error("تعذر قراءة قائمة المشتركين من Firestore.");
   docs.push(...(j.documents||[]));pageToken=j.nextPageToken||"";
  }while(pageToken);
  const tokens=[...new Set(docs.map(d=>d.fields&&d.fields.token&&d.fields.token.stringValue).filter(Boolean))];
  let sent=0,failed=0;const failureCodes={};const failureSamples=[];
  for(let i=0;i<tokens.length;i+=200){
   const chunk=tokens.slice(i,i+200);
   const results=await Promise.all(chunk.map(async t=>{
    try{
     const r=await fetch("https://fcm.googleapis.com/v1/projects/"+PROJECT_ID+"/messages:send",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({message:{token:t,data:{title,body,url:"/"},webpush:{headers:{Urgency:"normal"}}}})});
     if(r.ok)return {ok:true};
     const j=await r.json().catch(()=>({}));
     const code=String(j.error&&j.error.status||("HTTP_"+r.status));
     failureCodes[code]=(failureCodes[code]||0)+1;
     if(failureSamples.length<3)failureSamples.push({code,message:String(j.error&&j.error.message||"رفض Firebase طلب الإرسال.").slice(0,220)});
     return {ok:false};
    }catch(e){
     failureCodes.NETWORK_ERROR=(failureCodes.NETWORK_ERROR||0)+1;
     if(failureSamples.length<3)failureSamples.push({code:"NETWORK_ERROR",message:"تعذر الاتصال بخدمة Firebase."});
     return {ok:false};
    }
   }));
   sent+=results.filter(x=>x.ok).length;failed+=results.filter(x=>!x.ok).length;
  }
  const historyId=crypto.randomUUID();
  const createdAt=new Date().toISOString();
  const historyUrl=new URL(historyBase);historyUrl.searchParams.set("documentId",historyId);
  const history=await fetch(historyUrl,{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({fields:{title:{stringValue:title},body:{stringValue:body},sent:{integerValue:String(sent)},total:{integerValue:String(tokens.length)},createdAt:{timestampValue:createdAt}}})});
  const historyResult=await history.json().catch(()=>({}));
  if(!history.ok)throw new Error("تم تنفيذ الإرسال، لكن فشل حفظ سجل الإشعار في Firestore (HTTP "+history.status+").");
  const verifyUrl=historyBase+"/"+encodeURIComponent(historyId);
  const verifyHistory=await fetch(verifyUrl,{headers:{Authorization:"Bearer "+token}});
  const verifyData=await verifyHistory.json().catch(()=>({}));
  const savedFields=verifyData.fields||{};
  const savedTitle=savedFields.title&&savedFields.title.stringValue;
  const savedBody=savedFields.body&&savedFields.body.stringValue;
  if(!verifyHistory.ok||savedTitle!==title||savedBody!==body){
   throw new Error("أُرسل الإشعار، لكن فشل التحقق من وجوده في سجل Firestore بعد الحفظ. كود القراءة: "+verifyHistory.status+".");
  }
  if(tokens.length===0){
   res.status(200).json({sent:0,failed:0,total:0,warning:"لا يوجد أي جهاز مسجل حاليًا في قائمة المشتركين. يجب تفعيل الإشعارات من جهاز واحد على الأقل."});return;
  }
  if(sent===0){
   res.status(502).json({error:"لم يقبل Firebase إرسال الإشعار إلى أي جهاز.",sent,failed,total:tokens.length,failureCodes,failureSamples});return;
  }
  res.status(200).json({sent,failed,total:tokens.length,failureCodes,failureSamples,historyId,historyCreatedAt:createdAt});
 }catch(e){res.status(500).json({error:e.message||"حدث خطأ أثناء إرسال الإشعار."});}
};
