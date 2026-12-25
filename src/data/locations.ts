export type SpaceType = 'nail' | 'room';

export interface Space {
  id: string;
  name: string;
  type: SpaceType;
}

export interface Location {
  slug: string;
  city: string;
  name: string;
  /** preparing 籌備中、open 營業中、planned 規劃中 */
  status: 'preparing' | 'open' | 'planned';
  statusLabel: string;
  summary: string;
  spaces: Space[];
}

export const locations: Location[] = [
  {
    slug: 'zhongli',
    city: '桃園',
    name: '中壢首站',
    status: 'preparing',
    statusLabel: '開幕籌備中',
    summary: '約 45 坪，有 4 間獨立包廂和 2 個美甲座位，還有接待區與進修交流區。',
    spaces: [
      { id: 'room-1', name: '包廂 1', type: 'room' },
      { id: 'room-2', name: '包廂 2', type: 'room' },
      { id: 'room-3', name: '包廂 3', type: 'room' },
      { id: 'room-4', name: '包廂 4', type: 'room' },
      { id: 'nail-1', name: '美甲座 1', type: 'nail' },
      { id: 'nail-2', name: '美甲座 2', type: 'nail' },
    ],
  },
  {
    slug: 'taipei',
    city: '台北',
    name: '台北據點',
    status: 'planned',
    statusLabel: '規劃中',
    summary: '直營或與在地美容院合作，評估中',
    spaces: [],
  },
  {
    slug: 'taichung',
    city: '台中',
    name: '台中據點',
    status: 'planned',
    statusLabel: '規劃中',
    summary: '直營或與在地美容院合作，評估中',
    spaces: [],
  },
  {
    slug: 'kaohsiung',
    city: '高雄',
    name: '高雄據點',
    status: 'planned',
    statusLabel: '規劃中',
    summary: '直營或與在地美容院合作，評估中',
    spaces: [],
  },
];

export const flagship = locations[0];

/** 首站還沒開幕。開幕後把上面的 status 改成 'open'，時段表、預約頁和常見問題的說法會一起換掉 */
export const beforeOpening = flagship.status === 'preparing';

export const zones = [
  {
    id: 'rooms',
    name: '獨立包廂',
    size: '4 間',
    detail: '有智慧門禁和獨立隔間，適合需要隱私的美睫與一般美容。',
    rent: '時租、日租、月租',
  },
  {
    id: 'nail',
    name: '美甲區',
    size: '2 座位',
    detail: '座位旁加強通風和照明，耗材也有固定的收納位置。',
    rent: '時租、日租、月租',
  },
  {
    id: 'reception',
    name: '接待區',
    size: '櫃檯與等候座位',
    detail: '客人到了先在這裡休息，順便看看當月的會員禮。',
    rent: '共用',
  },
  {
    id: 'commons',
    name: '公共與進修交流區',
    size: '休息、洗手消毒、儲物、拍照',
    detail: '平常用來休息和拍作品，上課時變成教室。',
    rent: '共用',
  },
];
