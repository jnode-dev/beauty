/** 全站共用資訊。沒有的聯絡方式留 null，畫面會自動隱藏。 */
export const site = {
  name: 'Beauty Hub',
  nameZh: '美業共享基地',
  /** 品牌標語，一行一段 */
  slogan: ['不必自己開店', '也能擁有自己的', '美業事業'],
  description:
    'Beauty Hub 美業共享基地出租美甲座位和獨立包廂，可以時租、日租或月租，還有考照輔導和免費進修課。不必自己開店，也能開始接案。',
  email: null as string | null,
  phone: null as string | null,
  lineUrl: null as string | null,
  instagramUrl: null as string | null,
  /** 頁尾的專題聲明。若日後轉為實際營運，改成 null 即可移除。 */
  projectNotice: '本網站為行銷管理課程專題作品，價格、時段與據點皆為企劃示範。' as string | null,
};

export const team = ['徐雅淇', '蔣郁欣', '余佩琪', '翁人傑'];

export const mainNav = [
  { href: '/pros', label: '美業師進駐' },
  { href: '/guests', label: '顧客禮遇' },
  { href: '/locations', label: '據點空間' },
  { href: '/pricing', label: '方案價格' },
  { href: '/courses', label: '考照課程' },
  { href: '/about', label: '關於我們' },
];

export const footerNav = [
  {
    title: '美業師',
    links: [
      { href: '/pros', label: '進駐方式' },
      { href: '/pricing', label: '方案與價格' },
      { href: '/booking', label: '預約空間' },
      { href: '/rules', label: '場地使用規範' },
    ],
  },
  {
    title: '課程與禮遇',
    links: [
      { href: '/courses', label: '考照與創業課程' },
      { href: '/guests', label: '顧客會員禮遇' },
      { href: '/guests#register', label: '登記開幕禮' },
    ],
  },
  {
    title: '基地',
    links: [
      { href: '/locations', label: '據點空間' },
      { href: '/about', label: '關於我們' },
      { href: '/faq', label: '常見問題' },
      { href: '/contact', label: '聯絡與場地合作' },
    ],
  },
];
