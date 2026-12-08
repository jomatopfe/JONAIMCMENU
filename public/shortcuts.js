(function(){var t=new URLSearchParams(location.search).get('tab');if(!t)return;
function go(){var b=[].slice.call(document.querySelectorAll('button,a,[role=tab]')).find(function(x){return new RegExp('^\\s*\\d\\.\\s*'+t,'i').test(x.textContent)});if(b){b.click();return true}}
var n=0,i=setInterval(function(){if(go()||++n>20)clearInterval(i)},250)})();
