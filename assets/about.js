(function(){
  var btn=document.getElementById('langBtn');
  function apply(lang){
    var en=lang==='en';
    document.documentElement.lang=en?'en':'ar';
    document.documentElement.dir=en?'ltr':'rtl';
    document.getElementById('pageAr').hidden=en;
    document.getElementById('pageEn').hidden=!en;
    btn.textContent=en?'العربية':'English';
    try{localStorage.setItem('arumah-lang',lang);}catch(e){}
  }
  var saved='ar'; try{saved=localStorage.getItem('arumah-lang')||'ar';}catch(e){}
  apply(saved==='en'?'en':'ar');
  function toggle(){apply(document.documentElement.lang==='en'?'ar':'en');}
  btn.addEventListener('click',toggle);
  var b2=document.getElementById('langBtnEn'); if(b2)b2.addEventListener('click',toggle);
  /* قياس محلي اختياري فقط: لا يُسجَّل شيء إلا إذا فعّل المستخدم
     «نشاط جهازك» داخل التطبيق، ويبقى على جهازه ولا يُرسل لأي مكان. */
  try{
    var raw=localStorage.getItem('arumah-analytics-v1');
    if(raw){var st=JSON.parse(raw);
      if(st&&st.enabled&&Array.isArray(st.events)){
        st.events.push({type:'page',label:'about',surface:'public',at:new Date().toISOString()});
        if(st.events.length>500)st.events=st.events.slice(st.events.length-500);
        localStorage.setItem('arumah-analytics-v1',JSON.stringify(st));
      }}
  }catch(e){}
})();
