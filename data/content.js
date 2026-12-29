/* 本地内容源：后端模式由 config.js 自动切换，此文件仅作离线兜底 */
window.BLOG_CONTENT = {
  "site": {
    "title": "Frud Blog",
    "slogan": "Never Say Never",
    "hero": "assets/hero-art.jpg",
    "heroSlides": [
      {
        "id": "cat-star",
        "src": "assets/hero-art.jpg",
        "caption": "一方小小的灵感栖息地"
      }
    ],
    "desktopWidgets": [
      {
        "id": "clock",
        "span": "full"
      },
      {
        "id": "calendar",
        "span": "half"
      },
      {
        "id": "weather",
        "span": "full"
      },
      {
        "id": "music",
        "span": "full"
      },
      {
        "id": "profile",
        "span": "full"
      }
    ],
    "heroTitle": "Frud_",
    "heroMotto": "Never Say Never.",
    "heroIntro": "穷则独善其身，达则兼善天下。",
    "avatar": "assets/avatar-cat.jpg",
    "pet": "assets/pet-cat.png"
  },
  "profile": {
    "name": "Frud_",
    "quote": "Never forget what you are. The rest of the world will not. Wear it like armor, and it can never be used to hurt you.",
    "stats": [
      {
        "value": 4,
        "label": "文章"
      },
      {
        "value": 8,
        "label": "分类"
      },
      {
        "value": 60,
        "label": "标签"
      }
    ],
    "socials": [
      {
        "icon": "◉",
        "label": "GitHub",
        "url": "#"
      },
      {
        "icon": "✉",
        "label": "邮箱",
        "url": "#"
      },
      {
        "icon": "◍",
        "label": "RSS",
        "url": "#"
      },
      {
        "icon": "✕",
        "label": "X",
        "url": "#"
      },
      {
        "icon": "✎",
        "label": "知乎",
        "url": "#"
      },
      {
        "icon": "❖",
        "label": "更多",
        "url": "#"
      }
    ]
  },
  "posts": [
    {
      "title": "从被动检索到主动导航：NapMem 让大模型学会“使用记忆”",
      "desc": "论文阅读笔记：将记忆转化成智能体可以学习使用的结构化动作空间",
      "date": "2026.07.11",
      "views": 11,
      "tags": [
        "Agent Memory",
        "RL"
      ],
      "cover": "assets/post-napmem.jpg",
      "coverSide": "right",
      "id": "p001",
      "slug": "post-001",
      "body": "论文阅读笔记：将记忆转化成智能体可以学习使用的结构化动作空间"
    },
    {
      "title": "RL学习笔记-西湖大学赵世钰版（更新中）",
      "desc": "学习强化学习原理的笔记",
      "date": "2026.06.30",
      "views": 35,
      "tags": [
        "RL"
      ],
      "cover": "assets/post-rl.jpg",
      "coverSide": "left",
      "id": "p002",
      "slug": "post-002",
      "body": "学习强化学习原理的笔记"
    },
    {
      "title": "FluxMem：把记忆看成一张会不断改写的图",
      "desc": "论文阅读笔记：从静态检索到动态演化的记忆连接",
      "date": "2026.05.29",
      "views": 9,
      "tags": [
        "Agent Memory",
        "LLM"
      ],
      "cover": "assets/post-fluxmem.jpg",
      "coverSide": "left",
      "id": "p003",
      "slug": "post-003",
      "body": "论文阅读笔记：从静态检索到动态演化的记忆连接"
    },
    {
      "title": "高质量播客推荐",
      "desc": "个人爱听的 Podcast",
      "date": "2026.05.25",
      "views": 5,
      "tags": [
        "AI",
        "Podcast"
      ],
      "cover": "assets/post-podcast.jpg",
      "coverSide": "left",
      "id": "p004",
      "slug": "post-004",
      "body": "个人爱听的 Podcast"
    },
    {
      "title": "DPO：直接偏好优化",
      "desc": "RLHF-PPO 的两个核心缺陷：两阶段训练中奖励模型若有偏差会导致策略次优，且 PPO 需要四个大模型，成本极高。",
      "date": "2026.08.07",
      "views": 347,
      "tags": [
        "Agent Memory",
        "DPO"
      ],
      "cover": "",
      "coverSide": "right",
      "gradientText": "DPO",
      "id": "p005",
      "slug": "post-005",
      "body": "RLHF-PPO 的两个核心缺陷：两阶段训练中奖励模型若有偏差会导致策略次优，且 PPO 需要四个大模型，成本极高。"
    }
  ],
  "projects": [
    {
      "name": "vLLM",
      "icon": "📁",
      "desc": "高吞吐、低延迟的 LLM 推理与服务引擎。支持 PagedAttention、连续批处理、张量并行等核心技术，可显著提升大模型推理效率，是当前最流行的..."
    },
    {
      "name": "Claude Code Skills",
      "icon": "📁",
      "desc": "Anthropic 官方发布的 Claude Code Agent Skills 仓库。包含构建 AI Agent 的能力示例、模式与最佳实践，是学习 Agent 开发的权威参考资源。"
    },
    {
      "name": "LightRAG",
      "icon": "📁",
      "desc": "香港大学数据科学实验室开发的轻量级 RAG 框架，基于知识图谱与检索，支持增量更新和混合检索，在性能与成本间取得了极佳的平衡。"
    },
    {
      "name": "verL",
      "icon": "📁",
      "desc": "字节跳动火山引擎开源的高效强化学习框架，专为 LLM RLHF 训练设计。支持 PPO、GRPO 等算法，可灵活扩展至多机多卡分布式训练。"
    },
    {
      "name": "learning_research",
      "icon": "📁",
      "desc": "系统化的科研方法论与经验总结，涵盖论文阅读、实验设计、写作技巧与科研全流程，是研究生和科研新人的必备指南。"
    },
    {
      "name": "ProDa",
      "icon": "📁",
      "desc": "面向 AI 训练的数据引擎平台，提供从原始语料质量问题检测的全流程工具链，支持数据合成、标注、基准测试等，是数据科学与工程的实用 IDE。"
    },
    {
      "name": "Mem0",
      "icon": "📁",
      "desc": "面向 AI Agent 的长期记忆层，自动提取、整合与检索用户偏好，让对话系统拥有可持续更新的个性化记忆。"
    },
    {
      "name": "Qwen-Agent",
      "icon": "📁",
      "desc": "基于通义千问的 Agent 开发框架，内置工具调用、代码解释器和 RAG 能力，可快速搭建具备复杂任务处理能力的智能助手。"
    }
  ],
  "photos": [
    {
      "title": "奉化印象",
      "desc": "2026年端午 · 奉化溪口雪窦山与弥勒大佛",
      "image": "assets/photo-1.jpg"
    },
    {
      "title": "长沙印象",
      "desc": "2025年6月 · 长沙之旅",
      "image": "assets/photo-2.jpg"
    },
    {
      "title": "哈尔滨印象",
      "desc": "2024年12月 · 哈尔滨之旅",
      "image": "assets/photo-3.jpg"
    },
    {
      "title": "故宫印象",
      "desc": "2024年秋 · 北京",
      "image": "assets/photo-4.jpg"
    },
    {
      "title": "古建印象",
      "desc": "2024年秋 · 北京",
      "image": "assets/photo-5.jpg"
    },
    {
      "title": "校园记忆",
      "desc": "2023年 · 那些平凡又闪亮的日子",
      "image": "assets/post-podcast.jpg"
    }
  ],
  "talks": [
    {
      "date": "2026.07.12",
      "emoji": "🌸",
      "text": "博客终于上线啦。兜兜转转好几次，这次总算满意了。"
    },
    {
      "date": "2026.07.08",
      "emoji": "📚",
      "text": "读完 NapMem，突然觉得“记忆”也可以是动作，而不只是仓库。"
    },
    {
      "date": "2026.06.30",
      "emoji": "☕",
      "text": "六点的咖啡店，靠窗的位置，适合把一周的混乱整理成几行字。"
    },
    {
      "date": "2026.06.18",
      "emoji": "🎧",
      "text": "单曲循环《神探》的第 100 天。有些歌是场景，不是声音。"
    },
    {
      "date": "2026.05.29",
      "emoji": "🌊",
      "text": "所谓成长，大概就是不断把记忆改写成一张更温柔的图。"
    }
  ],
  "notes": [
    {
      "author": "",
      "text": "太棒啦！",
      "date": "2026.07.06 10:31",
      "tone": "n1",
      "doodle": "✿"
    },
    {
      "author": "",
      "text": "功不唐捐",
      "date": "2026.06.09 11:16",
      "tone": "n2",
      "doodle": "❀"
    },
    {
      "author": "",
      "text": "凡是过往，皆为序章",
      "date": "2026.05.22 21:42",
      "tone": "n3",
      "doodle": "☁"
    },
    {
      "author": "",
      "text": "Never say never",
      "date": "2026.06.22 21:41",
      "tone": "n4",
      "doodle": "♡"
    },
    {
      "author": "",
      "text": "帮顶！",
      "date": "2026.05.23 20:37",
      "tone": "n5",
      "doodle": "✿"
    },
    {
      "author": "",
      "text": "好久不见",
      "date": "2026.05.21 20:23",
      "tone": "n6",
      "doodle": "★"
    },
    {
      "author": "",
      "text": "不错！",
      "date": "2026.05.21 20:02",
      "tone": "n7",
      "doodle": "✿"
    },
    {
      "author": "",
      "text": "好耶！",
      "date": "2026.05.21 19:53",
      "tone": "n8",
      "doodle": "❀"
    },
    {
      "author": "",
      "text": "测试一下",
      "date": "2026.05.21 19:55",
      "tone": "n9",
      "doodle": "☁"
    }
  ],
  "links": [
    {
      "title": "📖 星辉的小站",
      "desc": "一个同样喜欢写博客的人",
      "url": "#"
    },
    {
      "title": "🧠 LLM 笔记馆",
      "desc": "论文速读与实验记录",
      "url": "#"
    },
    {
      "title": "📷 光影簿",
      "desc": "关于摄影与旅行",
      "url": "#"
    },
    {
      "title": "🎧 声波邮局",
      "desc": "听歌，也听故事",
      "url": "#"
    }
  ],
  "about": {
    "heading": "你好，我是 Frud_",
    "paragraphs": [
      "这里记录我的科研经历、生活随笔，以及一路上遇到的人和事。希望这些文字能留存成长过程中的点点滴滴，也希望能给偶然路过的你一点小小的帮助。",
      "平时关注大模型、智能体记忆与强化学习，偶尔拍照、听歌、写点不着边际的随笔。"
    ]
  },
  "weather": {
    "city": "宁波市",
    "temp": "29°",
    "condition": "阴天",
    "range": "最高 29° 最低 25°",
    "forecast": [
      {
        "day": "明天",
        "temp": "29°",
        "icon": "☁",
        "low": "25°"
      },
      {
        "day": "周六",
        "temp": "29°",
        "icon": "☁",
        "low": "25°"
      },
      {
        "day": "周日",
        "temp": "28°",
        "icon": "☁",
        "low": "25°"
      },
      {
        "day": "周一",
        "temp": "28°",
        "icon": "☁",
        "low": "24°"
      }
    ],
    "humidity": "73%",
    "wind": "东风 2级",
    "aqi": "68"
  },
  "music": {
    "source": "demo",
    "playlistId": "",
    "songId": "",
    "embedType": "playlist",
    "auto": 0,
    "embedHeight": 450,
    "tracks": [
      {
        "title": "神探",
        "artist": "丁世光",
        "duration": "04:35",
        "cover": "assets/album.jpg",
        "neteaseId": "",
        "lyricMeta": [
          "编曲：丁世光",
          "作词：丁世光 / 叶喜儿 / 李双周",
          "作曲：丁世光",
          "制作人：叶喜儿"
        ],
        "lyrics": [
          "你的眼神 像夜里的光",
          "照见我 藏起来的慌张",
          "如果爱是场 漫长的调查",
          "我愿意 做你的同谋啊",
          "神探 你别急着下结论",
          "答案就藏在 每一次靠近"
        ]
      },
      {
        "title": "神秘嘉宾",
        "artist": "林宥嘉",
        "duration": "04:12",
        "cover": "assets/album.jpg",
        "neteaseId": "",
        "lyricMeta": [],
        "lyrics": [
          "我踩着梦的阶梯",
          "走进了一座迷雾森林",
          "谁的心事被天使窃听",
          "泛起涟漪",
          "时间它帮我设计下一秒",
          "谁是神秘嘉宾",
          "小心翼翼揭开了面具",
          "掌声鼓励",
          "谁闯进我的场地谁让我措手不及",
          "我早就预备的剧情你却给我一笔",
          "狡猾地致命地正中我红心",
          "我跟谁变得亲密谁逐渐离我远去",
          "华丽演出共襄盛举唯有你的背影",
          "友情客串却留下刻骨铭心的回忆",
          "你按了我的门铃我终于",
          "从呵欠中苏醒",
          "紧张兮兮对你说一句",
          "欢迎光临",
          "全场观众都离席剩下我",
          "还在原地寻觅",
          "耳边听着谢幕的歌曲",
          "走不出去",
          "谁闯进我的场地谁让我措手不及",
          "我早就预备的剧情你却给我一笔",
          "狡猾地致命地正中我红心",
          "我跟谁变得亲密谁逐渐离我远去",
          "华丽演出共襄盛举唯有你的背影",
          "友情客串却留下刻骨铭心的回忆",
          "我搬到谁的隔壁谁成了我的邻居",
          "鸣谢生命有你参与笑纳我的邀请",
          "曲终人散却写下不会结束的结局"
        ]
      },
      {
        "title": "慢冷",
        "artist": "梁静茹",
        "duration": "04:48",
        "cover": "assets/album.jpg",
        "neteaseId": "",
        "lyricMeta": [
          "作词 : 姚若龙",
          "作曲 : 萧煌奇",
          "编曲 : Martin Tang",
          "OP：Great Music Publishing Ltd.",
          "OP：Warner/Chappell Music Taiwan Ltd."
        ],
        "lyrics": [
          "说完了 好像话都说完了",
          "总是沉默对坐着",
          "眼里是浓浓夜色",
          "感情是偏执的 越爱越是偏执的",
          "不相信我看到的",
          "硬要说裂缝不过 是皱褶",
          "怎么先炽热的却先变冷了",
          "慢热的却停不了还在沸腾着",
          "看时光任性快跑随意就转折",
          "慢冷的人啊 会自我折磨",
          "冲动的人向来听不见挽留",
          "这世界大得让你很难不旅游",
          "浪漫让你温柔 也让你最惹人 泪流",
          "牵你手 若无其事牵你手",
          "你像被动的木偶",
          "多狠多让人厌恶 的剧透",
          "怎么先炽热的却先变冷了",
          "慢热的却停不了还在沸腾着",
          "看时光任性快跑随意就转折",
          "慢冷的人啊 会自我折磨",
          "冲动的人向来听不见挽留",
          "这世界大得让你很难不旅游",
          "浪漫让你温柔 也让你最惹人 泪流",
          "爱从不敌 性格 不死心最痛",
          "奈何 我总是记得开始",
          "被猛烈 爱的悸动",
          "怎么先炽热的却先变冷了",
          "慢热的却停不了还在沸腾着",
          "看时光任性快跑随意就转折",
          "慢冷的人啊 会自我折磨",
          "冲动的人向来听不见挽留",
          "这世界大得让你很难不旅游",
          "浪漫让你温柔 也让你最惹人 泪流"
        ]
      }
    ],
    "config": {
      "mode": "backend",
      "playlistId": "",
      "songId": "",
      "embedType": "playlist",
      "auto": 0,
      "embedHeight": 450
    }
  },
  "interactions": {
    "navigation": {
      "enabled": true
    },
    "search": {
      "enabled": true
    },
    "theme": {
      "enabled": true,
      "darkIcon": "☀",
      "lightIcon": "☾"
    },
    "player": {
      "enabled": true,
      "autoplay": false
    },
    "lyrics": {
      "enabled": true
    },
    "notes": {
      "enabled": true,
      "maxLength": 40,
      "doodles": [
        "✿",
        "❀",
        "☁",
        "♡",
        "★"
      ]
    },
    "lightbox": {
      "enabled": true
    },
    "neteaseAccount": {
      "enabled": true
    },
    "pet": {
      "enabled": true,
      "phrases": [
        "喵~ 今天也要开心呀",
        "要不要听首歌？",
        "别熬夜啦！",
        "这里是我家，随便逛~",
        "Never say never ✨",
        "喵呜，点个赞吧"
      ]
    },
    "scrollReveal": {
      "enabled": true,
      "stagger": 70
    },
    "heroEntrance": {
      "enabled": true
    },
    "parallax": {
      "enabled": true,
      "strength": 26
    },
    "progressBar": {
      "enabled": true
    },
    "numberCount": {
      "enabled": true
    },
    "backToTop": {
      "enabled": true
    },
    "cursor": {
      "enabled": true,
      "color": "#e8a33c"
    },
    "tilt": {
      "enabled": true,
      "max": 9
    },
    "typewriter": {
      "enabled": true,
      "speed": 18
    },
    "themeReveal": {
      "enabled": true
    },
    "lightboxNav": {
      "enabled": true
    },
    "petalBurst": {
      "enabled": true
    },
    "linkUnderline": {
      "enabled": true
    },
    "intro": {
      "enabled": true,
      "default": "deepseek",
      "order": [
        "deepseek",
        "gpt",
        "claude",
        "gemini"
      ],
      "oncePerSession": false,
      "waitEndClick": true
    },
    "appearance": {
      "enabled": true,
      "defaultHue": 36,
      "themeMode": "system",
      "showHueSlider": true,
      "showLayoutToggle": true,
      "showEffectToggles": true,
      "darkIcon": "☀",
      "lightIcon": "☾"
    },
    "globalSearch": {
      "enabled": true,
      "shortcut": "Ctrl+K"
    }
  },
  "experiences": [
    {
      "date": "2026.07 — 至今",
      "title": "科研与开源实践",
      "org": "高校科研团队",
      "desc": "围绕大模型智能体记忆与强化学习开展研究，整理并开源系列学习笔记与实验工具。",
      "tags": [
        "Agent Memory",
        "RL",
        "开源"
      ]
    },
    {
      "date": "2026.03",
      "title": "个人博客上线",
      "org": "独立项目",
      "desc": "从零搭建并记录成长点滴，集成音乐、照片、留言与全站检索等个性化模块。",
      "tags": [
        "前端",
        "品牌博客"
      ]
    },
    {
      "date": "2025.09",
      "title": "强化学习系统学习",
      "org": "课程与自学",
      "desc": "系统梳理 RL 基础到策略优化方法，完成从理论到代码的完整笔记体系。",
      "tags": [
        "强化学习",
        "笔记"
      ]
    },
    {
      "date": "2024.06",
      "title": "第一篇论文阅读笔记",
      "org": "科研起步",
      "desc": "开始以结构化方式记录论文要点，逐渐形成自己的阅读与复盘方法论。",
      "tags": [
        "科研方法",
        "阅读"
      ]
    }
  ],
  "resources": [
    {
      "name": "Hugging Face",
      "icon": "🤗",
      "desc": "开源模型、数据集与工具社区的聚集地，AI 研究者必备。",
      "url": "https://huggingface.co/"
    },
    {
      "name": "arXiv",
      "icon": "📄",
      "desc": "预印本论文库，第一时间追踪前沿研究进展。",
      "url": "https://arxiv.org/"
    },
    {
      "name": "Papers with Code",
      "icon": "💻",
      "desc": "按论文找代码、按任务看榜单，复现实验的好帮手。",
      "url": "https://paperswithcode.com/"
    },
    {
      "name": "GitHub",
      "icon": "🐙",
      "desc": "代码托管与协作平台，也是开源项目的起点。",
      "url": "https://github.com/"
    },
    {
      "name": "网易云音乐",
      "icon": "🎧",
      "desc": "发现好音乐的地方，博客音乐模块的灵感来源。",
      "url": "https://music.163.com/"
    },
    {
      "name": "Noto Fonts",
      "icon": "🔤",
      "desc": "思源系列字体，中文排版与本站文字风格的基石。",
      "url": "https://fonts.google.com/noto"
    }
  ]
};
