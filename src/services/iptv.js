const PLAYLIST_MIRRORS = [
  'https://raw.githubusercontent.com/iptv-org/iptv/master/streams/in.m3u',
  'https://cdn.jsdelivr.net/gh/iptv-org/iptv@master/streams/in.m3u',
  'https://iptv-org.github.io/iptv/countries/in.m3u',
];

const inferCategory = (name, groupTitle) => {
  if (groupTitle && groupTitle !== 'Undefined') return groupTitle;
  const n = name.toLowerCase();
  if (/(news|samachar|aaj tak|ndtv|republic|times now|wion|dd news|cnbc|tv9|abp|india tv|ani|mirror now|bharat)/.test(n)) return 'News';
  if (/(music|mtv|vh1|9x|b4u music|mastiii|zing|sangeet|beats|jhankar|fm)/.test(n)) return 'Music';
  if (/(sport|cricket|star sports|sony ten|dd sports|eurosport|willow|fancode)/.test(n)) return 'Sports';
  if (/(movie|cinema|flix|b4u movies|zee cinema|sony max|star gold|filmy|action|bollywood|talkies)/.test(n)) return 'Movies';
  if (/(kid|cartoon|pogo|nickelodeon|nick|sonic|hungama|disney|chutti|kochu|discovery kids)/.test(n)) return 'Kids';
  if (/(bhakti|aast?ha|sanskar|satsang|god|gurbani|darshan|shakti|divya|vrindavan|ishwar)/.test(n)) return 'Devotional';
  return 'Entertainment';
};

export const parseM3U = (text, { httpsOnly = false } = {}) => {
  if (typeof text !== 'string' || !text.trim()) return [];
  const lines = text.split('\n');
  const channelMap = new Map();
  let currentMeta = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('#EXTINF:')) {
      const tvgIdMatch = line.match(/tvg-id="([^"]*)"/i);
      const tvgLogoMatch = line.match(/tvg-logo="([^"]*)"/i);
      const groupTitleMatch = line.match(/group-title="([^"]*)"/i);
      const commaIdx = line.lastIndexOf(',');
      const rawName = commaIdx !== -1 ? line.slice(commaIdx + 1).trim() : 'Unknown Channel';
      const cleanName = rawName.replace(/\s*\(\d+p\)\s*/gi, '').replace(/\s*\[[^\]]+\]\s*/g, '').trim() || rawName;
      const baseTvgId = (tvgIdMatch?.[1] || '').split('@')[0].trim();

      currentMeta = {
        key: (baseTvgId || cleanName).toLowerCase(),
        name: cleanName,
        logo: tvgLogoMatch?.[1] || '',
        category: inferCategory(cleanName, groupTitleMatch?.[1]?.trim()),
      };
    } else if ((line.startsWith('https://') || line.startsWith('http://')) && currentMeta) {
      if (httpsOnly && line.startsWith('http://')) {
        currentMeta = null;
        continue;
      }

      const existing = channelMap.get(currentMeta.key);
      if (existing) {
        if (!existing.urls.includes(line)) {
          existing.urls.push(line);
        }
        if (!existing.logo && currentMeta.logo) {
          existing.logo = currentMeta.logo;
        }
      } else {
        channelMap.set(currentMeta.key, {
          id: currentMeta.key,
          name: currentMeta.name,
          logo: currentMeta.logo,
          category: currentMeta.category,
          urls: [line],
        });
      }
      currentMeta = null;
    } else if (!line.startsWith('#EXTINF') && !line.startsWith('#')) {
      currentMeta = null;
    }
  }

  return [...channelMap.values()].sort((a, b) => a.name.localeCompare(b.name));
};

const fetchWithTimeout = async (url, timeoutMs = 6000) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
};

export const getIndianChannels = async () => {
  const isHttpsPage = typeof window !== 'undefined' && window.location?.protocol === 'https:';
  let lastError = null;

  for (const url of PLAYLIST_MIRRORS) {
    try {
      const response = await fetchWithTimeout(url, 6000);
      if (!response.ok) {
        lastError = new Error(`HTTP ${response.status}`);
        continue;
      }
      const text = await response.text();
      if (!text.includes('#EXTINF:')) {
        lastError = new Error('Empty or invalid playlist');
        continue;
      }
      const channels = parseM3U(text, { httpsOnly: isHttpsPage });
      if (channels.length > 0) {
        return channels;
      }
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error('Unable to load Live TV playlist');
};
