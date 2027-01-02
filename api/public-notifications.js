const crypto = require("crypto");
const PROJECT_ID = "abdulfattah-islamic";
function b64url(value){return Buffer.from(value).toString("base64url");}
async function accessToken(sa){
 const now=Math.floor(Date.now()/1000);
 const header=b64url(JSON.stringify({alg:"RS256",typ:"JWT"}));
 const claim=b64url(JSON.stringify({iss:sa.client_email,scope:"https://www.googleapis.com/auth/datastore",aud:"https://oauth2.googleapis.com/token",iat:now,exp:now+3600}));
 const input=header+"."+claim;
 const signer=crypto.createSign("RSA-SHA256");signer.update(input);signer.end();
 const assertion=input+"."+signer.sign(sa.private_key,"base64url");
 const form=new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion});
 const r=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:form});
 const j=await r.json();if(!r.ok||!j.access_token)throw new Error("تعذر الاتصال بخدمة الإشعارات.");
 return j.access_token;
}
module.exports=async function handler(req,res){
 res.setHeader("Cache-Control","no-store");
 res.setHeader("Access-Control-Allow-Origin","*");
 if(req.method!=="GET"){res.status(405).json({error:"Method not allowed"});return;}
 try{
  if(!process.env.FIREBASE_SERVICE_ACCOUNT_JSON){res.status(503).json({error:"خدمة عرض الإشعارات غير مهيأة."});return;}
  const sa=JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
  const token=await accessToken(sa);
  const base="https://firestore.googleapis.com/v1/projects/"+PROJECT_ID+"/databases/(default)/documents/notificationHistory";
  const debug=String(req.query&&req.query.debug||"")==="1";
  if(debug){
   const auth=String(req.headers.authorization||"");
   if(!auth.startsWith("Bearer ")){res.status(401).json({error:"يلزم تسجيل دخول المالك لفحص قائمة الإشعارات."});return;}
   const verify=await fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=AIzaSyC-vcmyQn-dH_NfdCMI-3-_NRM2-Ab3-eO4",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({idToken:auth.slice(7)})});
   const identity=await verify.json().catch(()=>({})),account=identity.users&&identity.users[0];
   if(!verify.ok||!account||String(account.email||"").toLowerCase()!=="abdobiltagy99@gmail.com"||account.emailVerified!==true){res.status(403).json({error:"تعذر التحقق من صلاحية المالك لفحص الجرس.",authHttpStatus:verify.status,identityError:identity.error&&identity.error.message||null,accountFound:!!account,emailMatches:!!account&&String(account.email||"").toLowerCase()==="abdobiltagy99@gmail.com",emailVerified:!!account&&account.emailVerified===true});return;}
   const targetId=String(req.query&&req.query.id||"").trim();
   const queryUrl="https://firestore.googleapis.com/v1/projects/"+PROJECT_ID+"/databases/(default)/documents:runQuery";
   const queryResponse=await fetch(queryUrl,{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({structuredQuery:{from:[{collectionId:"notificationHistory"}],orderBy:[{field:{fieldPath:"createdAt"},direction:"DESCENDING"}],limit:100}})});
   const queryData=await queryResponse.json().catch(()=>({}));
   if(!queryResponse.ok)throw new Error("فشل استعلام قائمة الجرس (HTTP "+queryResponse.status+").");
   const rows=(Array.isArray(queryData)?queryData:[]).filter(row=>row.document).map(row=>{
    const d=row.document,f=d.fields||{},id=(d.name||"").split("/").pop();
    return {id,createdAt:f.createdAt&&(f.createdAt.timestampValue||f.createdAt.stringValue)||d.createTime||null,hasTitle:!!(f.title&&f.title.stringValue),hasBody:!!(f.body&&f.body.stringValue),createdAtType:f.createdAt?Object.keys(f.createdAt)[0]:"missing"};
   });
   res.status(200).json({debug:true,rawCount:rows.length,targetId,targetFound:!!targetId&&rows.some(row=>row.id===targetId),rows});
   return;
  }
  const requestedId=String(req.query&&req.query.id||"").trim();
  if(requestedId){
   if(!/^[0-9a-f-]{36}$/i.test(requestedId)){res.status(400).json({error:"معرّف الإشعار غير صالح."});return;}
   const r=await fetch(base+"/"+encodeURIComponent(requestedId),{headers:{Authorization:"Bearer "+token}});
   const d=await r.json().catch(()=>({}));
   if(r.status===404){res.status(404).json({error:"الإشعار غير موجود في سجل النشر العام."});return;}
   if(!r.ok)throw new Error("تعذرت قراءة سجل الإشعار المحدد من Firestore (HTTP "+r.status+").");
   const f=d.fields||{};
   const item={id:requestedId,title:f.title&&f.title.stringValue||"",body:f.body&&f.body.stringValue||"",createdAt:f.createdAt&&(f.createdAt.timestampValue||f.createdAt.stringValue)||d.createTime||d.updateTime||null,url:f.url&&f.url.stringValue||""};
   if(!item.title||!item.body){res.status(422).json({error:"السجل موجود، لكن حقول العنوان أو النص ناقصة."});return;}
   res.status(200).json({item});return;
  }
  const queryUrl="https://firestore.googleapis.com/v1/projects/"+PROJECT_ID+"/databases/(default)/documents:runQuery";
  const queryResponse=await fetch(queryUrl,{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({structuredQuery:{from:[{collectionId:"notificationHistory"}],orderBy:[{field:{fieldPath:"createdAt"},direction:"DESCENDING"}],limit:100}})});
  const queryData=await queryResponse.json().catch(()=>({}));
  if(!queryResponse.ok)throw new Error("تعذر جلب أحدث الإشعارات من Firestore (HTTP "+queryResponse.status+").");
  const items=(Array.isArray(queryData)?queryData:[]).filter(row=>row.document).map(row=>{
   const d=row.document,f=d.fields||{};
   const title=f.title&&f.title.stringValue||"إشعار من الرواق";
   const body=f.body&&f.body.stringValue||"";
   const createdAt=(f.createdAt&&(f.createdAt.timestampValue||f.createdAt.stringValue))||d.createTime||d.updateTime||null;
   const url=f.url&&f.url.stringValue||"";
   return {id:(d.name||"").split("/").pop(),title,body,createdAt,url};
  }).filter(item=>item.title&&item.body);
  res.status(200).json({items});
 }catch(e){res.status(500).json({error:e.message||"حدث خطأ أثناء تحميل الإشعارات."});}
};
