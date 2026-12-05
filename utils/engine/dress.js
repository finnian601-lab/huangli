// 五行穿衣：由「日支五行」的生克关系推出五档穿衣指南。
// 档位规则经 9/17 样本（火日）解码：
//   吉·贵人色 = 日五行所生之色系（火生土→土色）
//   次吉·合作色 = 与日五行相同（火→火色）
//   平·招财色 = 克日五行之色（水克火→水色）
//   较差·消耗色 = 生日五行之色（木生火→木色）
//   不宜·不利色 = 日五行所克之色（火克金→金色）
const GEN = { '木': '火', '火': '土', '土': '金', '金': '水', '水': '木' };
const KE = { '木': '土', '土': '水', '水': '火', '火': '金', '金': '木' };

const COLORS = {
  '木': [
    { name: '绿色', hex: '#3e7d4f' }, { name: '青色', hex: '#4a8b8b' },
    { name: '翠色', hex: '#2f8f5b' }, { name: '浅绿', hex: '#a8c98f' },
  ],
  '火': [
    { name: '红色', hex: '#c0392b' }, { name: '粉色', hex: '#f0a6b8' },
    { name: '橙色', hex: '#e67e22' }, { name: '紫色', hex: '#8e5aa8' }, { name: '花色', hex: '#d17ba8' },
  ],
  '土': [
    { name: '黄色', hex: '#d9a441' }, { name: '咖啡', hex: '#6f4e37' },
    { name: '棕色', hex: '#8b5a2b' }, { name: '卡其', hex: '#c3b091' }, { name: '褐色', hex: '#96613a' },
  ],
  '金': [
    { name: '白色', hex: '#f2ede1' }, { name: '银色', hex: '#c0c0c0' },
    { name: '杏色', hex: '#e8c39e' }, { name: '乳白', hex: '#efe8d6' },
  ],
  '水': [
    { name: '黑色', hex: '#2c2c2c' }, { name: '蓝色', hex: '#2e5f8a' }, { name: '灰色', hex: '#8a8a8a' },
  ],
};

const GEMS = {
  '木': '孔雀蓝、绿幽灵、绿发晶、橄榄石、绿碧玺',
  '火': '红玛瑙、粉晶、石榴石、红纹石、红发晶',
  '土': '茶晶、黄玉、黄萤石、黄水晶',
  '金': '白水晶、月亮石、太阳石、金发晶、钛晶',
  '水': '黑玛瑙、黑曜石、黑发晶、黑碧玺、海蓝宝、托帕石',
};

function elemThatGens(e) { for (const k in GEN) { if (GEN[k] === e) return k; } }
function elemThatKes(e) { for (const k in KE) { if (KE[k] === e) return k; } }

function build(dayWuxing) {
  const e = dayWuxing;
  const defs = [
    {
      grade: '吉', label: '贵人色', elem: GEN[e], tagline: '出门有贵人、诸事顺利',
      note: '今日为' + e + '，' + e + '生' + GEN[e] + '，即大环境生你，易招贵人、易获扶助，与整体环境磁场合一圆融。',
    },
    {
      grade: '次吉', label: '合作色', elem: e, tagline: '与人合作、顺畅如意',
      note: '与当日五行相符，为幸运色，商务沟通、谈判合作时建议穿这类颜色。',
    },
    {
      grade: '平', label: '招财色', elem: elemThatKes(e), tagline: '做事较累、有财相遇',
      note: '与当日五行相克，为奋斗进财色，需付出更多努力，若成功能得到较大的收获。',
    },
    {
      grade: '较差', label: '消耗色', elem: elemThatGens(e), tagline: '付出消耗、万事较累',
      note: '生当日五行，即你去生大环境，万事较累，适合内心强大的人挑战。',
    },
    {
      grade: '不宜', label: '不利色', elem: KE[e], tagline: '运势受阻、办事欠顺',
      note: '大环境克你，办事成效差，易事倍功半、徒劳无功。',
    },
  ];
  return defs.map(function (d) {
    return {
      grade: d.grade,
      label: d.label,
      elem: d.elem,
      colors: COLORS[d.elem],
      tagline: d.tagline,
      note: d.note,
      gems: GEMS[d.elem],
    };
  });
}

module.exports = { build };
