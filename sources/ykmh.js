/** @type {import('./_venera_.js')} */
class YKMHSource extends ComicSource {
    name = "优酷漫画"
    key = "ykmh"
    version = "1.0.1"
    minAppVersion = "1.4.0"
    url = "https://raw.githubusercontent.com/YongkeDet/V-configs/main/sources/ykmh.js"

    static DEFAULT_DOMAIN = "ykmh.net"
    static PC_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36"
    static MOBILE_UA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36"

    settings = {
        domain: {
            title: "站点域名",
            type: "input",
            default: YKMHSource.DEFAULT_DOMAIN,
        }
    }

    get domain() {
        let raw = this.loadSetting("domain");
        if (typeof raw !== "string" || !raw.trim()) {
            return YKMHSource.DEFAULT_DOMAIN;
        }
        return raw.trim().replace(/^https?:\/\//i, "").replace(/^(?:www|m)\./i, "").replace(/\/.*$/, "");
    }

    get baseUrl() {
        return `https://www.${this.domain}`;
    }

    get mobileBaseUrl() {
        return `https://m.${this.domain}`;
    }

    normalizeUrl(rawUrl, preferMobile = false) {
        let base = preferMobile ? this.mobileBaseUrl : this.baseUrl;
        if (!rawUrl || typeof rawUrl !== "string") return base;
        let trimmed = rawUrl.trim();
        if (trimmed.startsWith("//")) return `https:${trimmed}`;
        if (/^https?:\/\//i.test(trimmed)) {
            if (preferMobile) {
                return trimmed.replace(/^https?:\/\/(?:www\.)?ykmh\.net/i, this.mobileBaseUrl)
                    .replace(new RegExp(`^https?://www\\.${this.domain.replace(/\./g, "\\.")}`, "i"), this.mobileBaseUrl);
            }
            return trimmed.replace(/^https?:\/\/(?:m\.)?ykmh\.net/i, this.baseUrl)
                .replace(new RegExp(`^https?://m\\.${this.domain.replace(/\./g, "\\.")}`, "i"), this.baseUrl);
        }
        return base + (trimmed.startsWith("/") ? trimmed : "/" + trimmed);
    }

    async fetchWithRetry(url, headers = {}, maxRetries = 3) {
        let reqHeaders = {
            "User-Agent": YKMHSource.PC_UA,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
            ...headers,
        };
        let lastErr = null;
        for (let attempt = 0; attempt < maxRetries; attempt++) {
            try {
                let res = await Network.get(url, reqHeaders);
                if (res && res.status === 200 && res.body && res.body.length > 500) {
                    return res;
                }
                let status = res ? res.status : "unknown";
                lastErr = new Error(
                    res && res.status === 200
                        ? `响应内容过短 (${res.body ? res.body.length : 0} bytes)`
                        : `Invalid status code: ${status}`
                );
                if (res && res.status !== 200 && ![403, 408, 429, 500, 502, 503, 504].includes(res.status)) {
                    throw lastErr;
                }
            } catch (e) {
                lastErr = e;
            }
            if (attempt < maxRetries - 1) {
                await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
            }
        }
        throw lastErr || new Error(`请求超时或失败：${url}`);
    }

    explore = [
        {
            title: "优酷漫画",
            type: "multiPartPage",

            load: async (page) => {
                let baseUrl = this.baseUrl;
                let mobileBaseUrl = this.mobileBaseUrl;

                function parseHotCarousel(html, origin) {
                    let hotComics = []
                    let carouselPattern = /<div class="sub-item">\s*<a href="([^"]+)" target="_blank"><img src="([^"]+)" alt="[^"]*"><\/a>\s*<div class="carousel-caption">\s*([^<]+)\s*<\/div>/g
                    let match
                    while ((match = carouselPattern.exec(html)) !== null) {
                        let cover = match[2]
                        if (cover.startsWith('//')) {
                            cover = 'https:' + cover
                        } else if (!cover.startsWith('http')) {
                            cover = origin + (cover.startsWith('/') ? cover : '/' + cover)
                        }
                        
                        hotComics.push(new Comic({
                            id: match[1], 
                            title: match[3].trim(), 
                            cover: cover, 
                            tags: [`热门推荐`],
                            description: "热门推荐漫画"
                        }))
                    }
                    if (hotComics.length === 0) {
                        let keywordPattern = /<li data-key="(\d+)"><a href="(https?:\/\/[^"]+\/manhua\/[^"]+)"[^>]*>([^<]+)<\/a><\/li>/g
                        while ((match = keywordPattern.exec(html)) !== null) {
                            hotComics.push(new Comic({
                                id: match[2], 
                                title: match[3], 
                                cover: `${origin}/images/default/cover.png`, 
                                tags: [`热门关键词`],
                                description: ""
                            }))
                        }
                    }
                    
                    return hotComics.slice(0, 10) 
                }

                function parseLatestComics(html, origin) {
                    let latestComics = []
                    let comicPattern = /<li data-key="(\d+)"><a class="image-link" href="([^"]+)" title="([^"]+)"><img src="([^"]+)"[^>]*><span class="tip"><p>([^<]*)<\/p><\/span><\/a><p><a href="[^"]*" title="[^"]*">([^<]+)<\/a><\/p>/g
                    let match
                    while ((match = comicPattern.exec(html)) !== null) {
                        let cover = match[4]
                        if (cover.startsWith('//')) {
                            cover = 'https:' + cover
                        } else if (!cover.startsWith('http')) {
                            cover = origin + (cover.startsWith('/') ? cover : '/' + cover)
                        }
                        
                        latestComics.push(new Comic({
                            id: match[2], 
                            title: match[3], 
                            cover: cover, 
                            tags: [match[5]], 
                            description: `更新至：${match[5]}`
                        }))
                    }
                    if (latestComics.length === 0) {
                        let mobilePattern = /<a class="ImgA" href="([^"]+)"[^>]*><(?:mip-)?img[^>]+src="([^"]+)"[^>]*>(?:<\/mip-img>)?<\/a>\s*<a class="txtA" href="[^"]+">([^<]+)<\/a>/g
                        let seen = new Set()
                        while ((match = mobilePattern.exec(html)) !== null) {
                            let id = match[1]
                            if (seen.has(id)) continue
                            seen.add(id)
                            let cover = match[2]
                            if (cover.startsWith('//')) {
                                cover = 'https:' + cover
                            } else if (!cover.startsWith('http')) {
                                cover = origin + (cover.startsWith('/') ? cover : '/' + cover)
                            }
                            latestComics.push(new Comic({
                                id: id,
                                title: match[3].trim(),
                                cover: cover,
                                tags: [],
                                description: ""
                            }))
                        }
                    }
                    return latestComics.slice(0, 20) 
                }

                let res = null;
                let origin = baseUrl;
                try {
                    res = await this.fetchWithRetry(baseUrl, { "User-Agent": YKMHSource.PC_UA }, 2);
                } catch (_) {
                    origin = mobileBaseUrl;
                    res = await this.fetchWithRetry(mobileBaseUrl, { "User-Agent": YKMHSource.MOBILE_UA }, 2);
                }

                let hotComics = parseHotCarousel(res.body, origin)
                let latestComics = parseLatestComics(res.body, origin)
                if (hotComics.length === 0 && latestComics.length === 0 && origin === baseUrl) {
                    origin = mobileBaseUrl;
                    res = await this.fetchWithRetry(mobileBaseUrl, { "User-Agent": YKMHSource.MOBILE_UA }, 2);
                    hotComics = parseHotCarousel(res.body, origin);
                    latestComics = parseLatestComics(res.body, origin);
                }

                let parts = []
                if (hotComics.length > 0) parts.push({ title: "热门推荐", comics: hotComics })
                if (latestComics.length > 0) parts.push({ title: "最新更新", comics: latestComics })
                return parts
            }
        }
    ]

        static category_param_dict = {
        "全部": "",
        "爱情": "aiqing",
        "剧情": "juqing",
        "欢乐向": "huanlexiang",
        "格斗": "gedou",
        "科幻": "kehuan",
        "伪娘": "weiniang",
        "节操": "jiecao",
        "恐怖": "kongbu",
        "悬疑": "xuanyi",
        "冒险": "maoxian",
        "校园": "xiaoyuan",
        "治愈": "zhiyu",
        "恋爱": "lianai",
        "奇幻": "qihuan",
        "热血": "rexue",
        "限制级": "xianzhiji",
        "魔法": "mofa",
        "后宫": "hougong",
        "魔幻": "mohuan",
        "轻小说": "qingxiaoshuo",
        "震撼": "zhenhan",
        "纯爱": "chunai",
        "少女": "shaonv",
        "战争": "zhanzheng",
        "武侠": "wuxia",
        "搞笑": "gaoxiao",
        "神鬼": "shengui",
        "竞技": "jingji",
        "幻想": "huanxiang",
        "神魔": "shenmo",
        "灵异": "lingyi",
        "百合": "baihe",
        "运动": "yundong",
        "体育": "tiyu",
        "惊悚": "jingsong",
        "日常": "richang",
        "绅士": "shenshi",
        "颜艺": "yanyi",
        "生活": "shenghuo",
        "四格": "sige",
        "萌系": "mengxi",
        "都市": "dushi",
        "同人": "tongren",
        "推理": "tuili",
        "耽美": "danmei",
        "卖肉": "mairou",
        "职场": "zhichang",
        "侦探": "zhentan",
        "战斗": "zhandou",
        "爆笑": "baoxiao",
        "总裁": "zongcai",
        "美食": "meishi",
        "性转换": "xingzhuanhuan",
        "励志": "lizhi",
        "西方魔幻": "xifangmohuan",
        "改编": "gaibian",
        "其他": "qita",
        "宅系": "zhaixi",
        "机战": "jizhan",
        "乙女": "yinv",
        "秀吉": "xiuji",
        "舰娘": "jianniang",
        "历史": "lishi",
        "猎奇": "lieqi",
        "社会": "shehui",
        "青春": "qingchun",
        "高清单行": "gaoqingdanxing",
        "东方": "dongfang",
        "橘味": "juwei",
        "音乐舞蹈": "yinyuewudao",
        "家庭": "jiating",
        "ゆり": "unknown",
        "彩虹": "caihong",
        "少年": "shaonian",
        "泡泡": "paopao",
        "宫斗": "gongdou",
        "动作": "dongzuo",
        "青年": "qingnian",
        "虐心": "nuexin",
        "泛爱": "fanai",
        "机甲": "jijia",
        "装逼": "zhuangbi",
        "#愛情": "aiqing2",
        "#長條": "zhangtiao",
        "#穿越": "chuanyue",
        "#生活": "shenghuo2",
        "TS": "TS",
        "#耽美": "danmei2",
        "#后宫": "hougong2",
        "#节操": "jiecao2",
        "#轻小说": "qingxiaoshuo2",
        "#奇幻": "qihuan2",
        "#悬疑": "xuanyi2",
        "#校园": "xiaoyuan2",
        "#爱情": "aiqing3",
        "#百合": "baihe2",
        "#长条": "changtiao",
        "#冒险": "maoxian2",
        "#搞笑": "gaoxiao2",
        "#欢乐向": "huanlexiang2",
        "#职场": "zhichang2",
        "#神鬼": "shengui2",
        "#生存": "shengcun",
        "#治愈": "zhiyu2",
        "#竞技": "jingji2",
        "#美食": "meishi2",
        "#其他": "qita2",
        "#机战": "jizhan2",
        "#战争": "zhanzheng2",
        "#科幻": "kehuan2",
        "#四格": "sige2",
        "#武侠": "wuxia2",
        "#重生": "zhongsheng",
        "#性转换": "xingzhuanhuan2",
        "#热血": "rexue2",
        "#伪娘": "weiniang2",
        "#异世界": "yishijie",
        "#萌系": "mengxi2",
        "#格斗": "gedou2",
        "#励志": "lizhi2",
        "#都市": "dushi2",
        "#惊悚": "jingsong2",
        "#侦探": "zhentan2",
        "#舰娘": "jianniang2",
        "#音乐舞蹈": "yinyuewudao2",
        "#TL": "TL",
        "#AA": "AA",
        "#转生": "zhuansheng",
        "#魔幻": "mohuan2",
        "---": "unknown2",
        "#彩色": "caise",
        "福瑞": "furui",
        "#FATE": "FATE",
        "西幻": "xihuan",
        "#C99": "C99",
        "#C101": "C101",
        "#历史": "lishi2",
        "#C102": "C102",
        "#无修正": "wuxiuzheng",
        "#C103": "C103",
        "#东方": "dongfang2",
        "栏目": "lanmu",
        "异世界": "yishijie2",
        "恶搞": "egao",
        "霸总": "bazong",
        "古风": "gufeng",
        "穿越": "chuanyue2",
        "玄幻": "xuanhuan",
        "日更": "rigeng",
        "吸血": "xixie",
        "萝莉": "luoli",
        "漫改": "mangai",
        "唯美": "weimei",
        "宅男腐女": "zhainanfunv",
        "老师": "laoshi",
        "诱惑": "youhuo",
        "杂志": "zazhi",
        "脑洞": "naodong",
        "其它": "qita3",
        "#恐怖": "kongbu2",
        "#C105": "C105",
        "权谋": "quanmou",
        "大陆": "dalu",
        "日本": "riben",
        "香港": "hongkong",
        "台湾": "taiwan",
        "欧美": "oumei",
        "韩国": "hanguo",
        "其它": "qita",
        "儿童漫画": "ertong",
        "少年漫画": "shaonian",
        "少女漫画": "shaonv",
        "青年漫画": "qingnian",
        "已完结": "wanjie",
        "连载中": "lianzai"
    }

    static comic_status = {
        "连载中": "ongoing",
        "已完结": "completed", 
        "暂停": "paused",
        "完结": "completed",
        "连载": "ongoing",
        "休刊": "paused",
        "未知状态": "unknown"
    }

    category = {
        title: "优酷漫画",
        parts: [
            {
                name: "主题",
                type: "fixed",
                categories: Object.keys(YKMHSource.category_param_dict),
                itemType: "category",
                categoryParams: Object.values(YKMHSource.category_param_dict),
            }
        ],
        enableRankingPage: false,
    }

    categoryComics = {
        load: async (category, param, options, page) => {
            let baseUrl = this.baseUrl;
            let mobileBaseUrl = this.mobileBaseUrl;
            let opt0 = (options && options[0]) ? options[0].split("-")[0] : "update";
            let opt1 = (options && options[1]) ? options[1].split("-")[0] : "0";
            let sort = (opt1 == 0 ? "" : "-") + opt0;
            let pathStr = (param === "" || param === undefined)
                ? `/list/${sort}/?page=${page}`
                : `/list/${param}/${sort}/${page}/`;

            function parseComicsList(html, origin) {
                let comics = []
                let comicPattern = /<li class="list-comic" data-key="(\d+)">\s*<a class="comic_img"\s+href="([^"]+)"><img src="([^"]+)" alt="([^"]*)"[^>]*><\/a>\s*<span class="comic_list_det"[^>]*>\s*<h3><a href="[^"]*">([^<]+)<\/a><\/h3>/g
                let match
                while ((match = comicPattern.exec(html)) !== null) {
                    let cover = match[3]
                    if (cover.startsWith('//')) {
                        cover = 'https:' + cover
                    } else if (!cover.startsWith('http')) {
                        cover = origin + (cover.startsWith('/') ? cover : '/' + cover)
                    }
                    comics.push(new Comic({
                        id: match[2],
                        title: match[5] || match[4], 
                        cover: cover,
                        tags: [],
                        description: ""
                    }))
                }
                if (comics.length === 0) {
                    let mobilePattern = /<a class="ImgA" href="([^"]+)"[^>]*><(?:mip-)?img[^>]+src="([^"]+)"[^>]*>(?:<\/mip-img>)?<\/a>\s*<a class="txtA" href="[^"]+">([^<]+)<\/a>/g
                    let seen = new Set()
                    while ((match = mobilePattern.exec(html)) !== null) {
                        if (seen.has(match[1])) continue
                        seen.add(match[1])
                        let cover = match[2]
                        if (cover.startsWith('//')) cover = 'https:' + cover
                        else if (!cover.startsWith('http')) cover = origin + (cover.startsWith('/') ? cover : '/' + cover)
                        comics.push(new Comic({
                            id: match[1],
                            title: match[3].trim(),
                            cover: cover,
                            tags: [],
                            description: ""
                        }))
                    }
                }
                return comics
            }

            let res = null;
            let origin = baseUrl;
            try {
                res = await this.fetchWithRetry(`${baseUrl}${pathStr}`, { "User-Agent": YKMHSource.PC_UA }, 2);
            } catch (_) {
                origin = mobileBaseUrl;
                res = await this.fetchWithRetry(`${mobileBaseUrl}${pathStr}`, { "User-Agent": YKMHSource.MOBILE_UA }, 2);
            }

            let comics = parseComicsList(res.body, origin)
            if (comics.length === 0 && origin === baseUrl) {
                origin = mobileBaseUrl;
                res = await this.fetchWithRetry(`${mobileBaseUrl}${pathStr}`, { "User-Agent": YKMHSource.MOBILE_UA }, 2);
                comics = parseComicsList(res.body, origin);
            }

            let maxPage = 1
            let pagePattern = /<li class="last"><a href="[^"]*\/(\d+)\/" data-page="\d+">尾页<\/a><\/li>/
            let pageMatch = res.body.match(pagePattern)
            if (pageMatch) {
                maxPage = parseInt(pageMatch[1])
            } else {
                let altPagePattern = /<li class="last"><a href="[^"]*" data-page="(\d+)">尾页<\/a><\/li>/
                let altMatch = res.body.match(altPagePattern)
                if (altMatch) {
                    maxPage = parseInt(altMatch[1]) + 1 
                }
            }

            return {
                comics: comics,
                maxPage: maxPage
            };
        },
        optionList: [
                {options:[
                    "update-更新时间",
                    "post-发布时间",
                    "click-点击量"
                ]},
                {options:[
                    "0-降序",
                    "1-升序"
                ]},
        ]
    }

    /// search related
    search = {
        load: async (keyword, options, page) => {
            let baseUrl = this.baseUrl;
            let encodedKeyword = encodeURIComponent(keyword);
            let url;
            if (page && page > 1) {
                url = `${baseUrl}/search/?keywords=${encodedKeyword}&page=${page}`;
            } else {
                url = `${baseUrl}/search/?keywords=${encodedKeyword}`;
            }
            
            let res = await this.fetchWithRetry(url);
            function parseSearchResults(html) {
                let comics = []
                let comicPattern = /<li class="list-comic" data-key="(\d+)"><a class="image-link"\s+href="([^"]+)"\s+title="([^"]+)"><img src="([^"]+)"[^>]*><\/a>\s*<p><a href="[^"]*"[^>]*>([^<]+)<\/a><\/p>\s*<p class="auth"><a href="[^"]*">([^<]*)<\/a><\/p>\s*<p class="newPage">([^<]*)<\/p>/g
                
                let match
                while ((match = comicPattern.exec(html)) !== null) {
                    let cover = match[4]
                    if (cover.startsWith('//')) {
                        cover = 'https:' + cover
                    } else if (!cover.startsWith('http')) {
                        cover = baseUrl + (cover.startsWith('/') ? cover : '/' + cover)
                    }
                    comics.push(new Comic({
                        id: match[2], 
                        title: match[3], 
                        cover: cover, 
                        tags: [match[6] || "未知作者", match[7] || ""], 
                        description: `作者：${match[6] || "未知作者"} | 更新至：${match[7] || "未知"}`
                    }))
                }
                
                return comics
            }

            let comics = parseSearchResults(res.body)
            let maxPage = 1
            let pagePattern = /<li class="last"><a href="[^"]*page=(\d+)"[^>]*>尾页<\/a><\/li>/
            let pageMatch = res.body.match(pagePattern)
            if (pageMatch) {
                maxPage = parseInt(pageMatch[1])
            } else {
                let altPagePattern = /<a href="[^"]*page=(\d+)"[^>]*>\s*(\d+)\s*<\/a>/g
                let matches = [...res.body.matchAll(altPagePattern)]
                if (matches.length > 0) {
                    maxPage = Math.max(...matches.map(m => parseInt(m[2])))
                }
            }

            return {
                comics: comics,
                maxPage: maxPage
            };
        },
        optionList: []
    }

    /// single comic related
    comic = {
        id: null,
        buildId: null,
    
        loadInfo: async (id) => {
            if (!id || typeof id !== 'string') {
                throw "ID不能为空";
            }
            let mobileBaseUrl = this.mobileBaseUrl;
            let wwwBaseUrl = this.baseUrl;
            let targetUrl = this.normalizeUrl(id, true);
            let desktopUrl = this.normalizeUrl(id, false);
            if (!targetUrl.endsWith('/')) {
                targetUrl += '/';
            }
            if (!desktopUrl.endsWith('/')) {
                desktopUrl += '/';
            }

            let res;
            try {
                res = await this.fetchWithRetry(targetUrl, {
                    'User-Agent': YKMHSource.MOBILE_UA,
                    'Referer': `${mobileBaseUrl}/`
                }, 3);
            } catch (mobileErr) {
                res = await this.fetchWithRetry(desktopUrl, {
                    'User-Agent': YKMHSource.PC_UA,
                    'Referer': `${wwwBaseUrl}/`
                }, 2);
            }

            function parseComicInfo(html) {
                try {
                    if (!html || typeof html !== 'string') {
                        return {
                            title: "未知标题",
                            cover: "https://m.ykmh.net/images/default/cover.png",
                            author: "未知作者",
                            status: "未知状态",
                            tags: [],
                            description: "暂无描述"
                        };
                    }
                    let title = "未知标题";
                    try {
                        let titleMatch = html.match(/<div class="BarTit" id="comicName">([^<]+)<\/div>/)
                            || html.match(/<h1[^>]*>([^<]+)<\/h1>/);
                        if (titleMatch && titleMatch[1]) {
                            title = titleMatch[1].trim();
                        }
                    } catch (e) {
                        console.warn("解析标题失败:", e);
                    }

                    let cover = `${mobileBaseUrl}/images/default/cover.png`;
                    try {
                        let coverMatch = html.match(/<div class="pic" id="Cover">\s*<mip-img src="([^"]+)"/)
                            || html.match(/<div class="comic_i_img"[\s\S]{0,200}?<img[^>]+src="([^"]+)"/)
                            || html.match(/<mip-img src="([^"]+)"/);
                        if (coverMatch && coverMatch[1]) {
                            cover = coverMatch[1];
                        }
                        if (cover.startsWith('//')) cover = 'https:' + cover;
                    } catch (e) {
                        console.warn("解析封面失败:", e);
                    }
                    let author = "未知作者";
                    try {
                        let authorMatch = html.match(/<p class="txtItme">\s*<span class="icon icon01"><\/span>\s*<a href="[^"]*">([^<]+)<\/a>\s*<\/p>/)
                            || html.match(/<span class="icon icon01"><\/span>\s*<a href="[^"]*">([^<]+)<\/a>/)
                            || html.match(/<li>\s*作者[：:]\s*<a[^>]*>([^<]+)<\/a>/);
                        if (authorMatch && authorMatch[1]) {
                            author = authorMatch[1].trim();
                        }
                    } catch (e) {
                        console.warn("解析作者失败:", e);
                    }
                    let status = "未知状态";
                    let tags = [];
                    try {
                        let txtItems = html.match(/<p class="txtItme">[\s\S]*?<\/p>/g);
                        if (txtItems) {
                            console.log("找到txtItme元素数量:", txtItems.length);
                            for (let item of txtItems) {
                                if (item.includes('icon icon02')) {
                                    let tagMatches = item.matchAll(/<a href="[^"]*\/list\/[^"]*\/">([^<]+)<\/a>/g);
                                    if (tagMatches) {
                                        for (let tagMatch of tagMatches) {
                                            if (tagMatch && tagMatch[1]) {
                                                let tagText = tagMatch[1].trim();
                                                if (tagText && !tags.includes(tagText)) {
                                                    tags.push(tagText);
                                                    if (tagText === '连载中' || tagText === '已完结' || tagText === '完结' || 
                                                        tagText === '连载' || tagText === '暂停' || tagText === '休刊') {
                                                        status = tagText;
                                                        console.log("找到状态标签:", tagText);
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                        
                        console.log("解析到状态:", status, "标签:", tags);
                    } catch (e) {
                        console.warn("解析标签失败:", e);
                        tags = [];
                    }
                    let description = "暂无描述";
                    try {
                        let descMatch = html.match(/<mip-showmore[^>]*id="showmore-des">\s*([^<]+(?:<[^>]+>[^<]*<\/[^>]+>[^<]*)*?)\s*<\/mip-showmore>/);
                        if (descMatch && descMatch[1]) {
                            description = descMatch[1].replace(/<[^>]+>/g, '').replace(/^\s*介绍:\s*/, '').trim();
                        }
                    } catch (e) {
                        console.warn("解析描述失败:", e);
                    }

                    return {
                        title: title || "未知标题",
                        cover: cover || "https://m.ykmh.net/images/default/cover.png",
                        author: author || "未知作者",
                        status: status || "未知状态",
                        tags: tags || [],
                        description: description || "暂无描述"
                    };
                } catch (error) {
                    console.error("parseComicInfo 总体错误:", error);
                    return {
                        title: "未知标题",
                        cover: "https://m.ykmh.net/images/default/cover.png",
                        author: "未知作者",
                        status: "未知状态",
                        tags: [],
                        description: "暂无描述"
                    };
                }
            }

            function parseChapters(html) {
                let allChaptersMap = new Map(); 
                let groupedChapters = new Map();
                
                try {
                    if (!html || typeof html !== 'string') {
                        return allChaptersMap;
                    }

                    let chapterGroupsPattern = /<div class="comic-chapters">[\s\S]*?<span class="Title">([^<]+)<\/span>[\s\S]*?<ul id="chapter-list-(\d+)"[^>]*>([\s\S]*?)<\/ul>/g;
                    
                    let groupMatch;
                    while ((groupMatch = chapterGroupsPattern.exec(html)) !== null) {
                        try {
                            if (groupMatch && groupMatch[1] && groupMatch[3]) {
                                let groupTitle = groupMatch[1].trim();
                                let groupContent = groupMatch[3];
                                let groupChapters = new Map();
                                
                                let chapterPattern = /<li>\s*<a href="([^"]+)"[^>]*>\s*<span>([^<]+)<\/span>\s*<\/a>\s*<\/li>/g;
                                
                                let chapterMatch;
                                while ((chapterMatch = chapterPattern.exec(groupContent)) !== null) {
                                    try {
                                        if (chapterMatch && chapterMatch[1] && chapterMatch[2]) {
                                            let chapterUrl = chapterMatch[1];
                                            let chapterTitle = chapterMatch[2].trim();                                    
                                            if (!chapterUrl.startsWith('http')) {
                                                chapterUrl = mobileBaseUrl + (chapterUrl.startsWith('/') ? chapterUrl : '/' + chapterUrl);
                                            }
                                            groupChapters.set(chapterUrl, chapterTitle);
                                            let finalChapterTitle = chapterTitle;
                                            if (groupTitle !== "连载列表") {
                                                finalChapterTitle = `[${groupTitle}] ${chapterTitle}`;
                                            }
                                            allChaptersMap.set(chapterUrl, finalChapterTitle);
                                        }
                                    } catch (e) {
                                        console.warn("解析单个章节失败:", e);
                                        continue;
                                    }
                                }
                                if (groupChapters.size > 0) {
                                    groupedChapters.set(groupTitle, groupChapters);
                                }
                            }
                        } catch (e) {
                            console.warn("解析章节组别失败:", e);
                            continue;
                        }
                    }
                
                    if (allChaptersMap.size === 0) {
                        console.warn("使用备用章节解析方法");
                        let allChapterPattern = /<li>\s*<a href="([^"]+)"[^>]*>\s*<span>([^<]+)<\/span>\s*<\/a>\s*<\/li>/g;
                        
                        let match;
                        while ((match = allChapterPattern.exec(html)) !== null) {
                            try {
                                if (match && match[1] && match[2]) {
                                    let chapterUrl = match[1];
                                    let chapterTitle = match[2].trim();
                                    if (!chapterUrl.startsWith('http')) {
                                        chapterUrl = mobileBaseUrl + (chapterUrl.startsWith('/') ? chapterUrl : '/' + chapterUrl);
                                    }
                                    
                                    allChaptersMap.set(chapterUrl, chapterTitle);
                                }
                            } catch (e) {
                                console.warn("解析单个章节失败:", e);
                                continue;
                            }
                        }
                    }
                    if (groupedChapters.size > 1) {
                        console.log("使用多分组模式");
                        return groupedChapters;
                    }
                    console.log("使用合并模式");
                    return allChaptersMap;
                    
                } catch (error) {
                    console.error("parseChapters 总体错误:", error);
                }
                
                return allChaptersMap;
            }
            function parseRecommends(html) {
                let recommends = [];
                try {
                    if (!html || typeof html !== 'string') {
                        return recommends;
                    }

                    let recommendPattern = /<li class="list-comic" data-key="[^"]*">\s*<a class="ImgA" href="([^"]+)"><mip-img src="([^"]+)"[^>]*alt="([^"]*)"[^>]*><\/mip-img><\/a>\s*<a class="txtA" href="[^"]+">([^<]+)<\/a>/g;
                    
                    let match;
                    let count = 0;
                    while ((match = recommendPattern.exec(html)) !== null && count < 10) {
                        try {
                            if (match && match[1] && match[2]) {
                                let recUrl = match[1];
                                let recCover = match[2];
                                let recTitle = (match[4] && match[4].trim()) || (match[3] && match[3].trim()) || "未知标题";              
                                recommends.push(new Comic({
                                    id: recUrl,
                                    title: recTitle,
                                    cover: recCover
                                }));
                                count++;
                            }
                        } catch (e) {
                            console.warn("解析单个推荐漫画失败:", e);
                            continue;
                        }
                    }
                } catch (error) {
                    console.error("parseRecommends 总体错误:", error);
                }
                
                return recommends;
            }

            try {
                this.comic.id = id;
                if (!res.body || typeof res.body !== 'string') {
                    throw "响应内容为空或格式错误";
                }
                
                let comicInfo = parseComicInfo(res.body);
                let chapters = parseChapters(res.body);
                let recommends = parseRecommends(res.body);
                comicInfo = comicInfo || {};
                if (!comicInfo.title) comicInfo.title = "未知标题";
                if (!comicInfo.author) comicInfo.author = "未知作者";
                if (!comicInfo.status) comicInfo.status = "未知状态";
                if (!comicInfo.description) comicInfo.description = "暂无描述";
                if (!comicInfo.cover) comicInfo.cover = "https://m.ykmh.net/images/default/cover.png";
                if (!comicInfo.tags || !Array.isArray(comicInfo.tags)) comicInfo.tags = [];
                let updateInfo = "暂无更新";
                try {
                    if (chapters && chapters.size > 0) {
                        let latestChapter = null;
                        let firstValue = Array.from(chapters.values())[0];
                        if (firstValue instanceof Map) {
                            for (let groupChapters of chapters.values()) {
                                if (groupChapters.size > 0) {
                                    latestChapter = Array.from(groupChapters.values())[0];
                                    break;
                                }
                            }
                        } else {
                            latestChapter = firstValue;
                        }
                        
                        if (latestChapter) {
                            updateInfo = `更新至：${latestChapter}`;
                        }
                    }
                } catch (e) {
                    console.warn("获取更新信息失败:", e);
                }
                let mappedStatus = comicInfo.status;
                try {
                    if (YKMHSource.comic_status && comicInfo.status) {
                        mappedStatus = YKMHSource.comic_status[comicInfo.status];
                        if (!mappedStatus) {
                            if (comicInfo.status.includes('连载')) {
                                mappedStatus = "ongoing";
                            } else if (comicInfo.status.includes('完结')) {
                                mappedStatus = "completed";
                            } else if (comicInfo.status.includes('暂停') || comicInfo.status.includes('休刊')) {
                                mappedStatus = "paused";
                            } else {
                                mappedStatus = comicInfo.status; // 保持原状态
                            }
                        }
                    }
                } catch (e) {
                    console.warn("状态映射失败:", e);
                    mappedStatus = comicInfo.status;
                }

                return {
                    title: comicInfo.title,
                    cover: comicInfo.cover,
                    description: comicInfo.description,
                    tags: {
                        "作者": [comicInfo.author],
                        "状态": [mappedStatus],
                        "更新": [updateInfo],
                        "标签": comicInfo.tags
                    },
                    chapters: chapters || new Map(),
                    recommend: recommends || []
                };
                
            } catch (error) {
                console.error("loadInfo详细错误:", error);
                throw `解析漫画信息失败: ${error.message || error}`;
            }
        },
        loadEp: async (comicId, epId) => {
            if (!comicId || typeof comicId !== 'string') {
                throw "漫画ID不能为空";
            }
            
            if (!epId || typeof epId !== 'string') {
                throw "章节ID不能为空";
            }
            let mobileBaseUrl = this.mobileBaseUrl;
            let wwwBaseUrl = this.baseUrl;
            let mobileUrl = this.normalizeUrl(epId, true);
            let desktopUrl = this.normalizeUrl(epId, false);

            function parseChapterImages(html, fallbackOrigin) {
                let images = [];
                let pathMatch = html.match(/var\s+chapterPath\s*=\s*["']([^"']*)["']\s*;/);
                let chapterPath = pathMatch ? pathMatch[1] : "";
                let scriptMatch = html.match(/var\s+chapterImages\s*=\s*(\[[\s\S]*?\]);/);
                if (scriptMatch) {
                    try {
                        let imageList = JSON.parse(scriptMatch[1]);
                        images = imageList.map(img => {
                            if (typeof img !== "string") return "";
                            let cleaned = img.trim();
                            if (!cleaned) return "";
                            if (cleaned.startsWith("//")) return "https:" + cleaned;
                            if (/^https?:\/\//i.test(cleaned)) return cleaned;
                            if (chapterPath && !cleaned.startsWith("/")) {
                                cleaned = chapterPath + cleaned;
                            }
                            return fallbackOrigin + (cleaned.startsWith('/') ? cleaned : '/' + cleaned);
                        }).filter(Boolean);
                    } catch (e) {
                    }
                }
                if (images.length === 0) {
                    let imgPattern = /<img[^>]+src="([^"]+)"[^>]*>/g;
                    let match;
                    while ((match = imgPattern.exec(html)) !== null) {
                        let imgSrc = match[1];
                        if (imgSrc.includes('cover') || imgSrc.includes('avatar') || 
                            imgSrc.includes('logo') || imgSrc.includes('icon') ||
                            imgSrc.includes('banner')) {
                            continue;
                        }
                        if (imgSrc.startsWith('//')) {
                            imgSrc = 'https:' + imgSrc;
                        } else if (!imgSrc.startsWith('http')) {
                            imgSrc = fallbackOrigin + (imgSrc.startsWith('/') ? imgSrc : '/' + imgSrc);
                        }
                        images.push(imgSrc);
                    }
                }
                if (images.length === 0) {
                    let containerPattern = /<div[^>]*class="[^"]*chapter[^"]*"[^>]*>(.*?)<\/div>/gs;
                    let containerMatch = html.match(containerPattern);
                    if (containerMatch) {
                        let containerHtml = containerMatch[1] || containerMatch[0];
                        let imgPattern = /<img[^>]+src="([^"]+)"/g;
                        let match;
                        while ((match = imgPattern.exec(containerHtml)) !== null) {
                            let imgSrc = match[1];
                            if (imgSrc.startsWith('//')) {
                                imgSrc = 'https:' + imgSrc;
                            } else if (!imgSrc.startsWith('http')) {
                                imgSrc = fallbackOrigin + (imgSrc.startsWith('/') ? imgSrc : '/' + imgSrc);
                            }
                            images.push(imgSrc);
                        }
                    }
                }
                return images;
            }

            const candidates = [
                { url: mobileUrl, origin: mobileBaseUrl, ua: YKMHSource.MOBILE_UA },
                { url: desktopUrl, origin: wwwBaseUrl, ua: YKMHSource.PC_UA },
            ];
            let lastErr = null;
            for (const c of candidates) {
                try {
                    let res = await this.fetchWithRetry(c.url, {
                        'User-Agent': c.ua,
                        'Referer': `${c.origin}/`,
                    }, 2);
                    let images = parseChapterImages(res.body || "", c.origin);
                    if (images.length > 0) {
                        return { images };
                    }
                } catch (err) {
                    lastErr = err;
                }
            }
            if (lastErr) {
                throw `请求章节失败: ${lastErr.message || lastErr}`;
            }
            throw "未找到章节图片，请稍后重试或检查站点域名设置";
        },
        onImageLoad: (url, comicId, epId) => {
            return {
                headers: {
                    'User-Agent': YKMHSource.PC_UA,
                    'Referer': `${this.baseUrl}/`,
                }
            };
        },
        onClickTag: (namespace, tag) => {
            if (namespace === "标签") {
                let r_tag = YKMHSource.category_param_dict[tag];
                return {
                    action: 'category',
                    keyword: `${tag}`,
                    param: `${r_tag}`,
                }
            }
            throw "未支持此类Tag检索"
        }
    }
}
