'use strict';

const API_BASE='https://generativelanguage.googleapis.com/v1beta/models/';
const MAX_AUDIO_BYTES=3*1024*1024;
const ALLOWED_TYPES=new Set(['audio/mpeg','audio/mp3','audio/wav','audio/x-wav','audio/ogg','audio/mp4','audio/aac','audio/webm','audio/flac']);

module.exports=async function handler(req,res){
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.setHeader('Cache-Control','no-store, max-age=0');
  res.setHeader('X-Content-Type-Options','nosniff');
  if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Method not allowed'});}
  const key=process.env.GEMINI_API_KEY;
  if(!key)return res.status(503).json({error:'خدمة التفريغ غير مهيأة على الخادم.'});
  let body=req.body;
  if(typeof body==='string'){try{body=JSON.parse(body)}catch(_){body=null}}
  if(!body||typeof body!=='object')return res.status(400).json({error:'تعذر قراءة الملف الصوتي.'});
  const mime=String(body.mimeType||'').toLowerCase();
  const data=String(body.audioBase64||'').replace(/^data:[^,]+,/, '');
  if(!ALLOWED_TYPES.has(mime))return res.status(415).json({error:'صيغة الصوت غير مدعومة. استخدم MP3 أو WAV أو M4A أو OGG أو WEBM.'});
  if(!data||data.length>Math.ceil(MAX_AUDIO_BYTES*4/3)+16)return res.status(413).json({error:'حجم الملف أكبر من 3 ميجابايت في النسخة الحالية.'});
  const model=(process.env.GEMINI_MODEL||'gemini-3.8-flash').trim();
  const prompt=`استمع إلى التسجيل العربي المرفق وفرّغه كما نُطق بدقة، مع الحفاظ على الكلمات وعدم إعادة الصياغة. أخرج JSON فقط بهذا الشكل:
{"segments":[{"start":0.0,"end":2.8,"text":"الجملة المنطوقة"}]}
قسّم الكلام إلى جمل أو مقاطع قصيرة مناسبة للعرض على فيديو. اكتب توقيت البداية والنهاية بالثواني نسبةً إلى بداية الملف، واجعل المقاطع متتابعة وغير متداخلة قدر الإمكان. لا تخترع كلاماً عند الصمت أو عدم وضوح الصوت؛ تجاهل الأجزاء غير المفهومة. أعد JSON صالحاً فقط دون Markdown أو مقدمة. التوقيتات تقديرية ويجب مراجعتها.`;
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),110000);
  try{
    const upstream=await fetch(API_BASE+encodeURIComponent(model)+':generateContent',{
      method:'POST',
      headers:{'Content-Type':'application/json','x-goog-api-key':key},
      body:JSON.stringify({contents:[{parts:[{text:prompt},{inline_data:{mime_type:mime,data}}]}],generationConfig:{responseMimeType:'application/json',temperature:0.1}}),
      signal:controller.signal
    });
    const payload=await upstream.json().catch(()=>({}));
    if(!upstream.ok)return res.status(upstream.status===429?429:502).json({error:payload?.error?.message||'تعذر تفريغ الصوت الآن. حاول مرة أخرى.'});
    const raw=(payload?.candidates?.[0]?.content?.parts||[]).map(p=>p.text||'').join('').trim();
    let parsed;
    try{parsed=JSON.parse(raw)}catch(_){return res.status(502).json({error:'وصل رد غير منسق من خدمة التفريغ. أعد المحاولة.'})}
    const segments=(Array.isArray(parsed.segments)?parsed.segments:[]).map(s=>({start:Number(s.start),end:Number(s.end),text:String(s.text||'').trim()})).filter(s=>Number.isFinite(s.start)&&Number.isFinite(s.end)&&s.start>=0&&s.end>s.start&&s.text).slice(0,1000);
    if(!segments.length)return res.status(422).json({error:'لم أستطع استخراج كلام واضح من التسجيل.'});
    return res.status(200).json({segments,model,notice:'التفريغ والتوقيتات آليان وقد يحتاجان إلى مراجعة.'});
  }catch(error){
    return res.status(error?.name==='AbortError'?504:502).json({error:error?.name==='AbortError'?'استغرق التفريغ وقتاً أطول من المتوقع. جرّب ملفاً أقصر.':'تعذر الاتصال بخدمة التفريغ.'});
  }finally{clearTimeout(timer)}
};
