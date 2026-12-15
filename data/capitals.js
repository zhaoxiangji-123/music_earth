/**
 * 世界首都数据集
 * 坐标为市中心近似值（WGS84），人口为都会区量级估算。
 * 这些数据用于 3D 地球上的标记位置与信息卡内容。
 */
export const CAPITALS = [
  // ── 亚洲 ──────────────────────────────────────────────
  { slug:'beijing',      zh:'北京',      en:'Beijing',      country:'中国',        cen:'China',         lat:39.9042,  lon:116.4074, pop:'约 2,180 万', landmark:'紫禁城 · 天安门',   fact:'拥有 3000 余年建城史，中轴线全长约 7.8 公里。' },
  { slug:'tokyo',        zh:'东京',      en:'Tokyo',        country:'日本',        cen:'Japan',         lat:35.6762,  lon:139.6503, pop:'约 3,700 万', landmark:'东京塔 · 涩谷十字路口', fact:'全球人口最多的都会区，轨道交通日均客流超 4000 万人次。' },
  { slug:'seoul',        zh:'首尔',      en:'Seoul',        country:'韩国',        cen:'South Korea',   lat:37.5665,  lon:126.9780, pop:'约 2,600 万', landmark:'景福宫 · 汉江',     fact:'汉江穿城而过，江南区因一首歌成为全球流行文化地标。' },
  { slug:'newdelhi',     zh:'新德里',    en:'New Delhi',    country:'印度',        cen:'India',         lat:28.6139,  lon:77.2090,  pop:'约 3,200 万', landmark:'印度门 · 红堡',     fact:'1911 年起规划建设，与旧德里共同构成德里国家首都辖区。' },
  { slug:'bangkok',      zh:'曼谷',      en:'Bangkok',      country:'泰国',        cen:'Thailand',      lat:13.7563,  lon:100.5018, pop:'约 1,070 万', landmark:'大皇宫 · 玉佛寺',   fact:'泰语全称长达 160 多个字母，是全球名字最长的首都。' },
  { slug:'singapore',    zh:'新加坡',    en:'Singapore',    country:'新加坡',      cen:'Singapore',     lat:1.3521,   lon:103.8198, pop:'约 590 万',   landmark:'滨海湾金沙 · 鱼尾狮', fact:'城市国家，国土面积约 730 平方公里，仍在持续填海扩张。' },
  { slug:'jakarta',      zh:'雅加达',    en:'Jakarta',      country:'印度尼西亚',  cen:'Indonesia',     lat:-6.2088,  lon:106.8456, pop:'约 3,400 万', landmark:'独立纪念碑 · 老城区', fact:'位于爪哇岛西北，因地面沉降，印尼正规划迁都至努山塔拉。' },
  { slug:'hanoi',        zh:'河内',      en:'Hanoi',        country:'越南',        cen:'Vietnam',       lat:21.0278,  lon:105.8342, pop:'约 850 万',   landmark:'还剑湖 · 文庙',     fact:'越南首都，拥有千年历史，法式建筑与东南亚街巷交织。' },
  { slug:'kualalumpur',  zh:'吉隆坡',    en:'Kuala Lumpur', country:'马来西亚',    cen:'Malaysia',      lat:3.1390,   lon:101.6869, pop:'约 800 万',   landmark:'双子塔 · 独立广场', fact:'双子塔高 451.9 米，1998 至 2004 年间为世界最高建筑。' },
  { slug:'riyadh',       zh:'利雅得',    en:'Riyadh',       country:'沙特阿拉伯',  cen:'Saudi Arabia',  lat:24.7136,  lon:46.6753,  pop:'约 770 万',   landmark:'王国中心 · 老城',   fact:'名称在阿拉伯语中意为「花园」，建在阿拉伯半岛高原上。' },
  { slug:'ankara',       zh:'安卡拉',    en:'Ankara',       country:'土耳其',      cen:'Türkiye',       lat:39.9334,  lon:32.8597,  pop:'约 570 万',   landmark:'安纳托利亚文明博物馆', fact:'1923 年取代伊斯坦布尔成为首都，是典型的内陆规划首都。' },

  // ── 欧洲 ──────────────────────────────────────────────
  { slug:'london',       zh:'伦敦',      en:'London',       country:'英国',        cen:'United Kingdom',lat:51.5074,  lon:-0.1278,  pop:'约 950 万',   landmark:'大本钟 · 伦敦塔桥', fact:'泰晤士河横贯城区，地铁系统 1863 年通车，是世界最早的地铁。' },
  { slug:'paris',        zh:'巴黎',      en:'Paris',        country:'法国',        cen:'France',        lat:48.8566,  lon:2.3522,   pop:'约 1,100 万', landmark:'埃菲尔铁塔 · 塞纳河', fact:'塞纳河两岸被列为世界文化遗产，市区划分为 20 个区。' },
  { slug:'berlin',       zh:'柏林',      en:'Berlin',       country:'德国',        cen:'Germany',       lat:52.5200,  lon:13.4050,  pop:'约 380 万',   landmark:'勃兰登堡门 · 柏林墙', fact:'1990 年两德统一后重新成为首都，城市面积是巴黎的 8 倍多。' },
  { slug:'rome',         zh:'罗马',      en:'Rome',         country:'意大利',      cen:'Italy',         lat:41.9028,  lon:12.4964,  pop:'约 430 万',   landmark:'斗兽场 · 万神殿',   fact:'城中嵌有梵蒂冈，是罕见的「国中之国」格局。' },
  { slug:'madrid',       zh:'马德里',    en:'Madrid',       country:'西班牙',      cen:'Spain',         lat:40.4168,  lon:-3.7038,  pop:'约 670 万',   landmark:'普拉多博物馆 · 王宫', fact:'地处伊比利亚半岛中部高原，海拔约 650 米。' },
  { slug:'moscow',       zh:'莫斯科',    en:'Moscow',       country:'俄罗斯',      cen:'Russia',        lat:55.7558,  lon:37.6173,  pop:'约 1,250 万', landmark:'红场 · 圣瓦西里大教堂', fact:'莫斯科地铁以深度和装饰著称，部分车站深达 80 余米。' },
  { slug:'athens',       zh:'雅典',      en:'Athens',       country:'希腊',        cen:'Greece',        lat:37.9838,  lon:23.7275,  pop:'约 320 万',   landmark:'帕特农神庙 · 卫城', fact:'欧洲最古老的首都之一，有记载的历史超过 3400 年。' },
  { slug:'stockholm',    zh:'斯德哥尔摩',en:'Stockholm',    country:'瑞典',        cen:'Sweden',        lat:59.3293,  lon:18.0686,  pop:'约 240 万',   landmark:'老城 · 瓦萨沉船博物馆', fact:'由 14 座岛屿组成，被称为「北方威尼斯」。' },
  { slug:'reykjavik',    zh:'雷克雅未克',en:'Reykjavík',    country:'冰岛',        cen:'Iceland',       lat:64.1466,  lon:-21.9426, pop:'约 14 万',    landmark:'哈尔格林姆教堂',   fact:'全球纬度最高的主权国家首都，冬季可见极光。' },
  { slug:'amsterdam',    zh:'阿姆斯特丹',en:'Amsterdam',    country:'荷兰',        cen:'Netherlands',   lat:52.3676,  lon:4.9041,   pop:'约 250 万',   landmark:'运河带 · 国立博物馆', fact:'运河带建于 17 世纪，2010 年被列入世界文化遗产。' },
  { slug:'lisbon',       zh:'里斯本',    en:'Lisbon',       country:'葡萄牙',      cen:'Portugal',      lat:38.7223,  lon:-9.1393,  pop:'约 290 万',   landmark:'贝伦塔 · 热罗尼莫斯修道院', fact:'欧洲最西端的首都，1755 年大地震后重建了庞巴尔下城。' },

  // ── 非洲 ──────────────────────────────────────────────
  { slug:'cairo',        zh:'开罗',      en:'Cairo',        country:'埃及',        cen:'Egypt',         lat:30.0444,  lon:31.2357,  pop:'约 2,200 万', landmark:'吉萨金字塔 · 尼罗河', fact:'非洲最大城市之一，吉萨金字塔群就在都会区边缘。' },
  { slug:'nairobi',      zh:'内罗毕',    en:'Nairobi',      country:'肯尼亚',      cen:'Kenya',         lat:-1.2921,  lon:36.8219,  pop:'约 500 万',   landmark:'内罗毕国家公园',   fact:'全球唯一一座市区边缘就有野生动物国家公园的首都。' },
  { slug:'abuja',        zh:'阿布贾',    en:'Abuja',        country:'尼日利亚',    cen:'Nigeria',       lat:9.0765,   lon:7.3986,   pop:'约 360 万',   landmark:'国家清真寺 · 阿索岩', fact:'1991 年取代拉各斯成为首都，是专为首都职能规划的新城。' },
  { slug:'pretoria',     zh:'比勒陀利亚',en:'Pretoria',    country:'南非',        cen:'South Africa',  lat:-25.7479, lon:28.2293,  pop:'约 260 万',   landmark:'联合大厦 · 蓝花楹', fact:'南非有三个首都，比勒陀利亚是行政首都，以蓝花楹大道闻名。' },

  // ── 美洲 ──────────────────────────────────────────────
  { slug:'washington',   zh:'华盛顿',    en:'Washington, D.C.', country:'美国',    cen:'United States', lat:38.9072,  lon:-77.0369, pop:'约 630 万',   landmark:'国会大厦 · 国家广场', fact:'1790 年选址规划，城市格局由法国工程师朗方设计。' },
  { slug:'ottawa',       zh:'渥太华',    en:'Ottawa',       country:'加拿大',      cen:'Canada',        lat:45.4215,  lon:-75.6972, pop:'约 140 万',   landmark:'国会山 · 丽都运河', fact:'丽都运河冬季结冰后成为世界最长的天然溜冰场。' },
  { slug:'mexicocity',   zh:'墨西哥城',  en:'Mexico City',  country:'墨西哥',      cen:'Mexico',        lat:19.4326,  lon:-99.1332, pop:'约 2,200 万', landmark:'宪法广场 · 太阳金字塔', fact:'建在阿兹特克古都特诺奇蒂特兰的湖床上，因抽水持续沉降。' },
  { slug:'brasilia',     zh:'巴西利亚',  en:'Brasília',     country:'巴西',        cen:'Brazil',        lat:-15.7975, lon:-47.8919, pop:'约 480 万',   landmark:'三权广场 · 大教堂', fact:'1960 年启用的规划城市，整体布局形似飞机，是世界文化遗产。' },
  { slug:'buenosaires',  zh:'布宜诺斯艾利斯', en:'Buenos Aires', country:'阿根廷', cen:'Argentina',    lat:-34.6037, lon:-58.3816, pop:'约 1,500 万', landmark:'五月广场 · 博卡区', fact:'探戈的诞生地，被称为「南美巴黎」。' },
  { slug:'lima',         zh:'利马',      en:'Lima',         country:'秘鲁',        cen:'Peru',          lat:-12.0464, lon:-77.0428, pop:'约 1,100 万', landmark:'武器广场 · 米拉弗洛雷斯', fact:'地处沙漠却濒临太平洋，年降水量极低，被称为「无雨城」。' },
  { slug:'santiago',     zh:'圣地亚哥',  en:'Santiago',     country:'智利',        cen:'Chile',         lat:-33.4489, lon:-70.6693, pop:'约 700 万',   landmark:'圣卢西亚山 · 大都会公园', fact:'背靠安第斯山脉，晴天可望见 5000 米以上的雪峰。' },
  { slug:'bogota',       zh:'波哥大',    en:'Bogotá',       country:'哥伦比亚',    cen:'Colombia',      lat:4.7110,   lon:-74.0721, pop:'约 1,100 万', landmark:'黄金博物馆 · 蒙塞拉特山', fact:'海拔约 2640 米，是全球海拔最高的主要首都之一。' },

  // ── 大洋洲 ────────────────────────────────────────────
  { slug:'canberra',     zh:'堪培拉',    en:'Canberra',     country:'澳大利亚',    cen:'Australia',     lat:-35.2809, lon:149.1300, pop:'约 46 万',    landmark:'国会大厦 · 格里芬湖', fact:'1913 年为调停悉尼与墨尔本之争而规划的内陆首都。' },
  { slug:'wellington',   zh:'惠灵顿',    en:'Wellington',   country:'新西兰',      cen:'New Zealand',   lat:-41.2865, lon:174.7762, pop:'约 43 万',    landmark:'蒂帕帕国家博物馆',  fact:'全球纬度最南的主权国家首都，以常年强风著称。' },
];

export default CAPITALS;
