// Stable IDs belong to this edition. Membership evidence and image sources are in docs/neptunia-card-materials.csv.
export const works = [
  {"id": "vii", "name": "新次元游戏 海王星 VII", "short": "海王星 VII", "english": "Megadimension Neptunia VII", "source": "https://www.compileheart.com/neptune/v2/characters/"},
  {"id": "reverse", "name": "海王星 Re★Verse", "short": "Re★Verse", "english": "Neptunia ReVerse", "source": "https://www.compileheart.com/neptune/gogo/chara/"},
  {"id": "svs", "name": "海王星 Sisters vs Sisters", "short": "Sisters vs Sisters", "english": "Neptunia: Sisters VS Sisters", "source": "https://www.compileheart.com/neptune/nepsis/chara/"},
];

export const groupNames = {
  "goddesses": "守护女神",
  "candidates": "女神候补生",
  "companions": "冒险伙伴",
  "travelers": "次元旅人",
  "forms": "女神形态"
};

export const cards = [
  {"id": "neptune", "characterId": "neptune", "formId": "base", "name": "涅普缇努", "english": "Neptune", "group": "goddesses", "rarity": "SSR", "description": "紫耀之都的守护女神，女神形态是绀紫之心。", "works": ["vii", "reverse", "svs"]},
  {"id": "noire", "characterId": "noire", "formId": "base", "name": "诺瓦露", "english": "Noire", "group": "goddesses", "rarity": "SR", "description": "黑土边域的守护女神，女神形态是圣黑之心。", "works": ["vii", "reverse", "svs"]},
  {"id": "blanc", "characterId": "blanc", "formId": "base", "name": "布兰", "english": "Blanc", "group": "goddesses", "rarity": "R", "description": "白露之滨的守护女神，萝姆与拉姆的姐姐。", "works": ["vii", "reverse", "svs"]},
  {"id": "vert", "characterId": "vert", "formId": "base", "name": "贝露", "english": "Vert", "group": "goddesses", "rarity": "R", "description": "绿荫箱庭的守护女神，女神形态是翡绿之心。", "works": ["vii", "reverse", "svs"]},
  {"id": "nepgear", "characterId": "nepgear", "formId": "base", "name": "涅普姬雅", "english": "Nepgear", "group": "candidates", "rarity": "SR", "description": "紫耀之都的女神候补生，也是涅普缇努的妹妹。", "works": ["vii", "reverse", "svs"]},
  {"id": "uni", "characterId": "uni", "formId": "base", "name": "优妮", "english": "Uni", "group": "candidates", "rarity": "R", "description": "黑土边域的女神候补生，也是诺瓦露的妹妹。", "works": ["vii", "reverse", "svs"]},
  {"id": "rom", "characterId": "rom", "formId": "base", "name": "萝姆", "english": "Rom", "group": "candidates", "rarity": "N", "description": "白露之滨的女神候补生，双胞胎中较年长的一位。", "works": ["vii", "reverse", "svs"]},
  {"id": "ram", "characterId": "ram", "formId": "base", "name": "拉姆", "english": "Ram", "group": "candidates", "rarity": "N", "description": "白露之滨的女神候补生，萝姆的双胞胎妹妹。", "works": ["vii", "reverse", "svs"]},
  {"id": "if", "characterId": "if", "formId": "base", "name": "伊芙", "english": "IF", "group": "companions", "rarity": "R", "description": "冒险公会的成员，在《重生 1》中与涅普缇努和康帕结伴旅行。", "works": ["vii", "reverse"]},
  {"id": "compa", "characterId": "compa", "formId": "base", "name": "康帕", "english": "Compa", "group": "companions", "rarity": "N", "description": "在《重生 1》中照顾受伤的涅普缇努，随后加入她的旅程。", "works": ["vii", "reverse"]},
  {"id": "histoire", "characterId": "histoire", "formId": "base", "name": "希丝媞", "english": "Histoire", "group": "companions", "rarity": "R", "description": "拥有自我意识的古书，与紫耀之都的历史密切相关。", "works": ["vii", "reverse"]},
  {"id": "5pb", "characterId": "5pb", "formId": "base", "name": "5pb.", "english": "5pb.", "group": "companions", "rarity": "N", "description": "以歌声活跃在游戏业界的角色，名字源自同名游戏厂商。", "works": ["reverse"]},
  {"id": "falcom", "characterId": "falcom", "formId": "base", "name": "法尔康", "english": "Falcom", "group": "companions", "rarity": "N", "description": "以日本游戏公司 Nihon Falcom 为原型的冒险者。", "works": ["reverse"]},
  {"id": "plutia", "characterId": "plutia", "formId": "base", "name": "普露露特", "english": "Plutia", "group": "travelers", "rarity": "SR", "description": "神次元紫耀之都的守护女神，在《神次元战记》中登场。", "works": ["reverse"]},
  {"id": "peashy", "characterId": "peashy", "formId": "base", "name": "碧雪", "english": "Peashy", "group": "travelers", "rarity": "N", "description": "在神次元登场的角色，女神形态是黄之心。", "works": ["reverse"]},
  {"id": "uzume", "characterId": "uzume", "formId": "base", "name": "天王星涡芽", "english": "Uzume Tennouboshi", "group": "travelers", "rarity": "SSR", "description": "涅普缇努和涅普姬雅在《新次元游戏 海王星 VII》的零次元遇到的女神。", "works": ["vii", "reverse"]},
  {"id": "older-neptune", "characterId": "older-neptune", "formId": "base", "name": "大人涅普缇努", "english": "Older Neptune", "group": "travelers", "rarity": "R", "description": "《新次元游戏 海王星 VII》中登场的次元旅行者。", "works": ["vii"]},
  {"id": "croire", "characterId": "croire", "formId": "base", "name": "克萝娲儿", "english": "Croire", "group": "travelers", "rarity": "N", "description": "能够穿越次元，在神次元和新次元的故事中登场。", "works": ["vii"]},
  {"id": "purple-heart", "characterId": "neptune", "formId": "purple-heart", "name": "绀紫之心", "english": "Purple Heart", "group": "forms", "rarity": "UR", "description": "涅普缇努的女神形态。", "works": ["vii", "reverse", "svs"]},
  {"id": "black-heart", "characterId": "noire", "formId": "black-heart", "name": "圣黑之心", "english": "Black Heart", "group": "forms", "rarity": "SSR", "description": "诺瓦露的女神形态。", "works": ["vii", "reverse", "svs"]},
  {"id": "white-heart", "characterId": "blanc", "formId": "white-heart", "name": "群白之心", "english": "White Heart", "group": "forms", "rarity": "SR", "description": "布兰的女神形态。", "works": ["vii", "reverse", "svs"]},
  {"id": "green-heart", "characterId": "vert", "formId": "green-heart", "name": "翡绿之心", "english": "Green Heart", "group": "forms", "rarity": "SR", "description": "贝露的女神形态。", "works": ["vii", "reverse", "svs"]},
  {"id": "purple-sister", "characterId": "nepgear", "formId": "purple-sister", "name": "紫色妹妹", "english": "Purple Sister", "group": "forms", "rarity": "SSR", "description": "涅普姬雅的女神化形态。", "works": ["vii", "reverse", "svs"]},
  {"id": "orange-heart", "characterId": "uzume", "formId": "orange-heart", "name": "绯橙之心", "english": "Orange Heart", "group": "forms", "rarity": "UR", "description": "天王星涡芽的女神形态。", "works": ["vii", "reverse"]},
];
