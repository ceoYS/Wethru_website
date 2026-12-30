/*
 * 시연 홈페이지 사본에 붙이는 도우미 (WeThru).
 *  - 색상은 이 파일이 다루지 않습니다. 미리보기 틀에서는 바깥 화면(WeThru)이 검증한 색상 3개에서 계산한 역할 토큰(--wt-*)을
 *    문서에 직접 붙이고, 전체 화면에서는 페이지 머리의 짧은 스크립트가 주소의 colors 값을 /brand-theme.css 로 넘깁니다.
 *  - 시연이므로 전화·문자·메일·외부 사이트 이동과 문의 전송을 막고, 왜 막혔는지 알려 줍니다.
 *  - 전체 화면으로 열었을 때는 위쪽에 시연 안내 띠를 붙입니다(미리보기 틀 안에서는 바깥 화면이 안내합니다).
 */
(function () {
  'use strict';
  var root = document.documentElement;
  var embedded = root.hasAttribute('data-embed');
  var note = (document.querySelector('meta[name="wt-demo-note"]') || {}).content || 'WeThru 시연 화면 · 실제 접수·예약은 받지 않습니다';

  // 안내 말풍선 (누른 자리 근처가 아니라 화면 아래 가운데에 잠깐 보입니다)
  var toast = document.createElement('div');
  toast.setAttribute('role', 'status');
  toast.style.cssText = 'position:fixed;left:50%;bottom:76px;z-index:2147483000;transform:translateX(-50%);max-width:min(92vw,440px);padding:12px 16px;background:#17191D;color:#fff;font:500 14px/1.5 "Pretendard Variable",Pretendard,system-ui,-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;border-radius:10px;text-align:center;word-break:keep-all;opacity:0;pointer-events:none;transition:opacity .2s';
  var timer;
  function say(text) {
    if (!toast.isConnected) document.body.appendChild(toast);
    toast.textContent = text;
    toast.style.opacity = '1';
    clearTimeout(timer);
    timer = setTimeout(function () { toast.style.opacity = '0'; }, 2600);
  }

  // 바깥으로 나가는 동작을 막습니다. 페이지 안의 이동(#구역)은 그대로 둡니다.
  document.addEventListener('click', function (event) {
    var link = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (!link || link.hasAttribute('data-wt-allow')) return;
    var href = link.getAttribute('href') || '';
    if (href.charAt(0) === '#') return;
    event.preventDefault();
    event.stopPropagation();
    say(/^(tel|sms|mailto):/i.test(href) ? '시연 화면입니다. 실제 전화·문자·메일로 연결하지 않습니다.' : '시연 화면입니다. 바깥 사이트로 이동하지 않습니다.');
  }, true);
  document.addEventListener('submit', function (event) {
    event.preventDefault();
    event.stopPropagation();
    say('시연 화면입니다. 입력한 내용은 어디에도 보내지 않습니다.');
  }, true);

  if (!embedded) {
    var bar = document.createElement('div');
    bar.setAttribute('data-wt-bar', '');
    bar.style.cssText = 'position:sticky;top:0;z-index:2147482000;display:flex;flex-wrap:wrap;gap:0 16px;align-items:center;justify-content:space-between;padding:2px 16px;background:#17191D;color:#fff;font:500 13px/1.5 "Pretendard Variable",Pretendard,system-ui,-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;word-break:keep-all';
    var back = document.createElement('a');
    back.href = '/#brand';
    back.setAttribute('data-wt-allow', '');
    back.textContent = '← WeThru로 돌아가기';
    back.style.cssText = 'color:#fff;text-decoration:underline;text-underline-offset:3px;min-height:40px;display:inline-flex;align-items:center';
    var text = document.createElement('span');
    text.textContent = note;
    bar.appendChild(back);
    bar.appendChild(text);
    document.body.insertBefore(bar, document.body.firstChild);
    // 화면 위에 고정된 머리글이 안내 띠를 덮지 않게 그만큼 내립니다.
    var fixed = document.querySelector('.site-header');
    var place = function () { if (fixed && getComputedStyle(fixed).position === 'fixed') fixed.style.top = Math.max(0, bar.getBoundingClientRect().bottom) + 'px'; };
    place();
    window.addEventListener('scroll', place, { passive: true });
    window.addEventListener('resize', place);
  }
})();
