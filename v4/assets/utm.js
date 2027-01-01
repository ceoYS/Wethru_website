// 같은 탭에서 처음 만난 UTM 한 세트만 사용합니다. 다른 링크의 값과 섞지 않습니다.
function diagnosisUtm() {
  const key = "wethru.diagnosis.utm";
  const names = ["utm_source", "utm_medium", "utm_content", "utm_campaign"];
  function read(search) {
    const params = new URLSearchParams(search);
    return Object.fromEntries(names.map(name => {
      const value = (params.get(name) || "").replace(/[\s\u0000-\u001f\u007f-\u009f]+/g, " ").trim();
      // 긴 URL 때문에 신청 요청이 Worker의 4096바이트 제한을 넘지 않게 합니다.
      return [name, Array.from(value).slice(0, 160).join("").trimEnd()];
    }));
  }

  const current = read(location.search);
  try {
    const saved = sessionStorage.getItem(key);
    if (saved) return read(saved);
    if (Object.values(current).some(Boolean)) {
      sessionStorage.setItem(key, new URLSearchParams(current).toString());
    }
  } catch {
    // 저장이 차단된 브라우저에서도 현재 URL의 값으로 신청할 수 있습니다.
  }
  return current;
}

diagnosisUtm();
