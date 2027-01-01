importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js");
firebase.initializeApp({
 apiKey:"AIzaSyC-vcmyQn-dH_NfdCMI3-_NRM2-Ab3-eO4",
 authDomain:"abdulfattah-islamic.firebaseapp.com",
 projectId:"abdulfattah-islamic",
 storageBucket:"abdulfattah-islamic.firebasestorage.app",
 messagingSenderId:"63407229652",
 appId:"1:63407229652:web:85cfd929b0fb62e1414941"
});
const messaging=firebase.messaging();
messaging.onBackgroundMessage(payload=>{
 const data=payload.data||{};
 const title=data.title||"رِواق بلتاجي";
 self.registration.showNotification(title,{
  body:data.body||"هناك جديد في رواق بلتاجي.",
  icon:"/favicon.png",
  badge:"/favicon.png",
  data:{url:data.url||"/"},
  dir:"rtl",
  lang:"ar"
 });
});
self.addEventListener("notificationclick",event=>{
 event.notification.close();
 const url=event.notification.data&&event.notification.data.url||"/";
 event.waitUntil(clients.matchAll({type:"window",includeUncontrolled:true}).then(list=>{
  for(const client of list){if("focus" in client){client.navigate(url);return client.focus();}}
  return clients.openWindow(url);
 }));
});
