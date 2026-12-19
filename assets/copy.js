(function(){document.querySelectorAll('[data-copy]').forEach(function(b){b.addEventListener('click',function(){
var e=document.getElementById(b.getAttribute('data-copy'));if(!e)return;
var o=b.textContent;
var done=function(){b.textContent=b.getAttribute('data-done')||'✓';setTimeout(function(){b.textContent=o;},1800);};
/* فشل الحافظة أو غيابها ما يعدّيش صامت: النص بيتميّز كله
   قدام المستخدم مع رسالة، فينسخه بإيده. */
var fallback=function(){
  var r=document.createRange();r.selectNodeContents(e);
  var sel=window.getSelection();sel.removeAllRanges();sel.addRange(r);
  e.setAttribute('tabindex','-1');if(e.focus)e.focus();
  b.textContent=document.documentElement.lang==='en'
    ?'Clipboard unavailable — the text is selected, copy it manually'
    :'الحافظة غير متاحة — النص مميَّز، انسخه يدويًا';
  setTimeout(function(){b.textContent=o;},4000);};
if(navigator.clipboard&&navigator.clipboard.writeText)
  navigator.clipboard.writeText(e.textContent.trim()).then(done,fallback);
else fallback();});});})();
