// Match whole place names. Keep accents: "Úc" is not the abbreviation "UC".
const marketAliases = {
  AU: ["Australia", "Australian", "Úc", "Úc Châu", "Sydney", "Melbourne", "Brisbane",
    "Perth", "Adelaide", "Canberra", "Hobart", "Gold Coast", "New South Wales", "Queensland"],
  VN: ["Việt Nam", "Viet Nam", "Vietnam", "Hà Nội", "Ha Noi", "Hanoi", "Hồ Chí Minh",
    "Ho Chi Minh", "HCM", "TPHCM", "Sài Gòn", "Saigon", "Đà Nẵng", "Da Nang", "Bình Dương", "Cần Thơ", "Hải Phòng", "Bắc Ninh", "Đồng Nai", "Nha Trang", "Nhật Tảo", "Vũng Tàu", "TP HCM"],
  US: ["USA", "United States", "Hoa Kỳ", "Mỹ"],
  GB: ["United Kingdom", "UK", "England", "Britain"],
  NZ: ["New Zealand", "Auckland", "Wellington"],
  CA: ["Canada", "Canadian", "Toronto", "Vancouver"],
  IN: ["India", "Mumbai", "Delhi"],
  CN: ["China", "Trung Quốc", "Shenzhen"],
  PH: ["Philippines", "Manila"],
  SG: ["Singapore"],
  TH: ["Thailand", "Bangkok", "Thái Lan", "ประเทศไทย", "กรุงเทพ", "กรุงเทพมหานคร", "เชียงใหม่", "Chiang Mai"]
};

function placeText(value) {
  return " " + String(value || "").normalize("NFKC").toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim() + " ";
}

function targetMarket(code, name, otherCountries = []) {
  code = String(code || "").trim().toUpperCase();
  name = String(name || "").trim();
  if (!code || code.length !== 2) {
    code = Object.keys(marketAliases).find(k => marketAliases[k].some(a => placeText(a) === placeText(name))) || code;
  }
  if (code === "UK") code = "GB";
  const names = new Set(marketAliases[code] || []);
  if (name && name.toUpperCase() !== code) names.add(name);
  let localName = "";
  if (/^[A-Z]{2}$/.test(code)) {
    const language = new Intl.Locale("und-" + code).maximize().language;
    for (const lang of new Set(["en", "vi", language])) {
      const label = new Intl.DisplayNames([lang], { type: "region", fallback: "none" }).of(code);
      if (label) names.add(label);
      if (lang === language) localName = label || "";
    }
  }
  const label = [...names][0];
  if (!label) throw new Error("Không xác định được quốc gia. Kiểm tra danh mục Social360.");
  const conflicts = Object.entries(marketAliases).filter(([k]) => k !== code).flatMap(([, list]) => list).filter(alias => alias !== "Mỹ");
  for (const other of otherCountries) {
    const region = String(other.code || "").trim().toUpperCase();
    if (region === code || !/^[A-Z]{2}$/.test(region)) continue;
    const english = new Intl.DisplayNames(["en"], {type:"region",fallback:"none"}).of(region);
    for (const alias of [other.name, english]) {
      if (alias && alias.length > 2 && alias !== "Mỹ" && !names.has(alias)) conflicts.push(alias);
    }
  }
  const phrases = [...new Set(conflicts)].map(alias => [alias, placeText(alias)])
    .filter(([, phrase]) => ![...names].some(n => placeText(n).includes(phrase)));
  const conflict = text => phrases.find(([, phrase]) => text.includes(phrase))?.[0] || "";
  const hasConflict = value => Boolean(conflict(placeText(value)));
  return {
    code, label, conflicts: hasConflict,
    wrongPlace(title) {
      const text = placeText(title);
      if ([...names].some(alias => text.includes(placeText(alias)))) return "";
      return conflict(text);
    },
    query(term) {
      if (code === "VN") return term.replace(/(^|\s)(việt nam|viet nam|vietnam|vn)(?=\s|$)/gi, " ").replace(/\s+/g, " ").trim().slice(0,120);
      const topic = term.trim().slice(0, 120);
      return [...names].some(alias => placeText(topic).includes(placeText(alias))) ? topic : topic + " " + (localName || label);
    },
    evidence(title) {
      const text = placeText(title);
      const match = [...names].find(alias => text.includes(placeText(alias)));
      if (!match || hasConflict(title)) return "";
      return match;
    }
  };
}

function cardEvidence(market, item) {
  return market.evidence(item.name) || (!market.conflicts(item.name)
    ? market.evidence(item.locationHint) : "");
}

function checkedGroup(job, uid, country, url, confirmed = false) {
  if (!job || job.running || job.uid !== uid) return null;
  const result = job.results?.find(r => r.item.url === url);
  if (job.countryId === 0) {
    if (!country.id || result?.verdict?.countryId !== country.id || result.item.countryId !== country.id) return null;
    if (result.verdict.status === "assigned") return result.item;
    const market = targetMarket(country.code, country.name);
    if (result.verdict.status !== "approved" || result.verdict.countryMatch !== true ||
        !result.verdict.place || market.evidence(result.item.locationHint) !== result.verdict.place) return null;
    return result.item;
  }
  if (job.countryId !== country.id) return null;
  const market = targetMarket(country.code, country.name);
  if (confirmed === true && result?.verdict?.status === "confirmCountry" &&
      !market.conflicts(result.item.name)) return result.item;
  if (result?.verdict?.status !== "approved" || result.verdict.countryMatch !== true) return null;
  const evidence = cardEvidence(market, result.item);
  return evidence && evidence === result.verdict.place ? result.item : null;
}
