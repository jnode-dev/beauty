export interface Course {
  slug: string;
  name: string;
  /** 課名太長時可以斷行的位置 */
  nameParts: string[];
  short: string;
  tuition: number;
  hours: number | null;
  tuitionNote: string;
  audience: string;
  summary: string;
  topics: { title: string; body: string }[];
  after: { title: string; headline: string[]; body: string };
}

export const courses: Course[] = [
  {
    slug: 'beauty-level-c',
    name: '美容丙級證照班',
    nameParts: ['美容丙級', '證照班'],
    short: '國家美容丙級考照輔導',
    tuition: 16800,
    hours: 36,
    tuitionNote: '含模擬考',
    audience: '想考取美容丙級、準備入行的人',
    summary: '學科、術科、考前衝刺一次準備好，考上就有地方開始接案。',
    topics: [
      { title: '學科解析', body: '整理考試範圍和常見題型，先抓住重點再開始背。' },
      { title: '護膚與彩妝實操', body: '小班上課，在真正的工作床和燈光下反覆練習。' },
      { title: '模擬考與考前衝刺', body: '照考場流程走一遍，找出時間和衛生動作上容易失分的地方。' },
    ],
    after: {
      title: '結業後',
      headline: ['媒合合作沙龍', '或首月租借 7 折'],
      body: '考到證照後，我們可以媒合你到合作沙龍工作。想自己接案，基地首月租借打 7 折。',
    },
  },
  {
    slug: 'nail-lash-startup',
    name: '美甲美睫創業班',
    nameParts: ['美甲美睫', '創業班'],
    short: '全科技術養成與檢定輔導',
    tuition: 24800,
    hours: 48,
    tuitionNote: '贈基礎材料包',
    audience: '零基礎，想靠美甲或美睫接案的人',
    summary: '從零開始學，一路帶到檢定。結業還送免費時段，讓你接第一批客人。',
    topics: [
      { title: '基礎學理', body: '認識指甲和睫毛的結構、材料特性與衛生消毒。' },
      { title: '全科技術養成', body: '從基本功練到完整款式，基礎材料包隨課程附贈。' },
      { title: '檢定輔導', body: '依你的程度準備二級或一級檢定。' },
    ],
    after: {
      title: '結業後',
      headline: ['送你 15 小時', '免費接案'],
      body: '結業就送 Beauty Hub 免費接案體驗券，等於 5 個 3 小時時段，可以直接拿來服務客人。',
    },
  },
  {
    slug: 'member-workshops',
    name: '租客免費進修課',
    nameParts: ['租客免費', '進修課'],
    short: '不定期技術與經營交流',
    tuition: 0,
    hours: null,
    tuitionNote: '租客會員免費報名',
    audience: '已經在 Beauty Hub 租用空間的會員',
    summary: '新款式、新手法、社群經營，基地不定期開課，租客會員免費參加。',
    topics: [
      { title: '美甲造型', body: '當季流行款式和手法示範。' },
      { title: '美睫開花技巧', body: '拆解手法，現場動手練。' },
      { title: '社群拍攝經營', body: '在拍照區拍出好作品，再把作品變成預約。' },
    ],
    after: {
      title: '報名方式',
      headline: ['開課前通知你', '月租會員優先報名'],
      body: '開課前會通知所有租客會員，不用一直回來查。',
    },
  },
];
