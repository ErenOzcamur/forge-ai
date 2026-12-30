import type { AppSpec, Field } from '../core/spec'
import { t } from '../core/i18n'

export interface Template {
  id: string
  category: string
  blurb: string
  spec: AppSpec
}

const text = (id: string, label: string): Field => ({ id, label, type: 'text', required: true, hidden: false })
const number = (id: string, label: string, min = 0, max?: number): Field =>
  ({ id, label, type: 'number', min, max, required: true, hidden: false })

function records(spec: Pick<AppSpec, 'title' | 'theme' | 'fields' | 'computed' | 'rules' | 'summaries' | 'params'>): AppSpec {
  return { schemaVersion: 1, mode: 'records', actions: [], ...spec }
}

function counter(field: string, label: string): AppSpec['actions'] {
  return [
    { id: field + '_artir', label: label + ' +1', steps: [{ op: 'add', field, by: 1 }], confirm: false },
    { id: field + '_azalt', label: label + ' −1', steps: [{ op: 'add', field, by: -1 }], confirm: false },
  ]
}

export const TEMPLATES: readonly Template[] = [
  {
    id: 'ders_notlari', category: t('Okul', 'School'),
    blurb: t('Vize ağırlığını ve geçme notunu ayarla, ders ortalamalarını gör.', 'Set the midterm weight and pass mark, see each course grade.'),
    spec: records({
      title: t('Ders notları', 'Course grades'), theme: 'paper',
      fields: [text('ders', t('Ders', 'Course')), number('vize', t('Vize', 'Midterm'), 0, 100), number('final', 'Final', 0, 100)],
      params: [
        { id: 'agirlik', label: t('Vize ağırlığı (%)', 'Midterm weight (%)'), value: 40, min: 0, max: 100 },
        { id: 'baraj', label: t('Geçme notu', 'Pass mark'), value: 60, min: 0, max: 100 },
      ],
      computed: [{ id: 'notu', label: t('Ders notu', 'Grade'), formula: '(vize * agirlik + final * (100 - agirlik)) / 100' }],
      rules: [
        { when: 'notu >= baraj', label: t('Geçti', 'Passed'), tone: 'good' },
        { when: 'notu < baraj', label: t('Kaldı', 'Failed'), tone: 'bad' },
      ],
      summaries: [
        { id: 'ortalama', agg: 'avg', of: 'notu', label: t('Not ortalaması', 'Average grade') },
        { id: 'en_dusuk', agg: 'min', of: 'notu', label: t('En düşük not', 'Lowest grade') },
      ],
    }),
  },
  {
    id: 'deneme_netleri', category: t('Okul', 'School'),
    blurb: t('Doğru ve yanlış sayılarını gir, denemelerdeki netlerini karşılaştır.', 'Enter right and wrong answers, compare your net scores across practice tests.'),
    spec: records({
      title: t('Deneme netleri', 'Practice tests'), theme: 'midnight',
      fields: [text('deneme', t('Deneme adı', 'Test name')), number('yanlis', t('Yanlış', 'Wrong')), number('dogru', t('Doğru', 'Right'))],
      params: [
        { id: 'oran', label: t('Bir doğruyu götüren yanlış sayısı', 'Wrong answers per lost point'), value: 4, min: 1, max: 10 },
        { id: 'hedef', label: t('Net hedefi', 'Target score'), value: 80, min: 1, max: 200 },
      ],
      computed: [
        { id: 'net', label: t('Net', 'Net score'), formula: 'dogru - yanlis / oran' },
        { id: 'eksik', label: t('Hedefe kalan net', 'Points to target'), formula: 'max(0, hedef - net)' },
      ],
      rules: [
        { when: 'net >= hedef', label: t('Hedefe ulaştın', 'On target'), tone: 'good' },
        { when: 'net < hedef', label: t('Hedefin altında', 'Below target'), tone: 'warn' },
      ],
      summaries: [
        { id: 'ortalama', agg: 'avg', of: 'net', label: t('Ortalama net', 'Average score') },
        { id: 'rekor', agg: 'max', of: 'net', label: t('En yüksek net', 'Best score') },
      ],
    }),
  },
  {
    id: 'aylik_butce', category: t('Para', 'Money'),
    blurb: t('Her ayın gelirinden giderleri çıkar, birikim hedefini takip et.', 'Take spending from income each month and track your savings goal.'),
    spec: records({
      title: t('Aylık bütçe', 'Monthly budget'), theme: 'midnight',
      fields: [text('ay', t('Ay', 'Month')), number('gider', t('Gider (TL)', 'Spending')), number('gelir', t('Gelir (TL)', 'Income'))],
      params: [{ id: 'hedef', label: t('Aylık birikim hedefi (TL)', 'Monthly savings goal'), value: 1000, min: 0, max: 100000 }],
      computed: [{ id: 'bakiye', label: t('Kalan (TL)', 'Left over'), formula: 'gelir - gider' }],
      rules: [
        { when: 'bakiye < 0', label: t('Açık var', 'Overspent'), tone: 'bad' },
        { when: 'bakiye < hedef', label: t('Hedefin altında', 'Below target'), tone: 'warn' },
        { when: 'bakiye >= hedef', label: t('Hedefe ulaştın', 'On target'), tone: 'good' },
      ],
      summaries: [
        { id: 'toplam', agg: 'sum', of: 'bakiye', label: t('Toplam kalan (TL)', 'Total left over') },
        { id: 'harcama', agg: 'avg', of: 'gider', label: t('Ortalama gider (TL)', 'Average spending') },
      ],
    }),
  },
  {
    id: 'taksit_takibi', category: t('Para', 'Money'),
    blurb: t('Eşit taksitli alışverişlerinde kalan borcu ve aylık ödemeyi gör.', 'See what you still owe and pay each month on equal instalments.'),
    spec: records({
      title: t('Taksit takibi', 'Instalments'), theme: 'paper',
      fields: [text('alisveris', t('Alışveriş', 'Purchase')), number('tutar', t('Taksit tutarı (TL)', 'Instalment amount'), 0.01), number('adet', t('Kalan taksit sayısı', 'Instalments left'))],
      params: [],
      computed: [
        { id: 'borc', label: t('Kalan borç (TL)', 'Still owed'), formula: 'tutar * adet' },
        { id: 'aylik', label: t('Aylık ödeme (TL)', 'Monthly payment'), formula: 'min(borc, tutar)' },
      ],
      rules: [
        { when: 'adet == 0', label: t('Ödendi', 'Paid'), tone: 'good' },
        { when: 'adet <= 1', label: t('Son taksit', 'Last one'), tone: 'warn' },
        { when: 'adet > 1', label: t('Devam ediyor', 'In progress'), tone: 'warn' },
      ],
      summaries: [
        { id: 'toplam', agg: 'sum', of: 'borc', label: t('Toplam borç (TL)', 'Total owed') },
        { id: 'odeme', agg: 'sum', of: 'aylik', label: t('Aylık toplam (TL)', 'Total per month') },
      ],
    }),
  },
  {
    id: 'kosu_gunlugu', category: t('Spor', 'Sport'),
    blurb: t('Mesafeyi ve süreyi gir, koşu hızını hedefinle karşılaştır.', 'Enter distance and time, compare your speed with your target.'),
    spec: records({
      title: t('Koşu günlüğü', 'Running log'), theme: 'paper',
      fields: [text('kosu', t('Parkur veya tarih', 'Route or date')), number('sure', t('Süre (dk)', 'Time (min)'), 0.01), number('mesafe', t('Mesafe (km)', 'Distance (km)'), 0.01)],
      params: [{ id: 'hedef', label: t('Hedef hız (km/sa)', 'Target speed (km/h)'), value: 10, min: 1, max: 40 }],
      computed: [{ id: 'hiz', label: t('Hız (km/sa)', 'Speed (km/h)'), formula: 'mesafe * 60 / sure' }],
      rules: [
        { when: 'hiz >= hedef', label: t('Hedefe ulaştın', 'On target'), tone: 'good' },
        { when: 'hiz < hedef', label: t('Hedefin altında', 'Below target'), tone: 'warn' },
      ],
      summaries: [
        { id: 'toplam', agg: 'sum', of: 'mesafe', label: t('Toplam mesafe (km)', 'Total distance (km)') },
        { id: 'rekor', agg: 'max', of: 'hiz', label: t('En yüksek hız (km/sa)', 'Top speed (km/h)') },
      ],
    }),
  },
  {
    id: 'mac_skoru', category: t('Spor', 'Sport'),
    blurb: t('İki takımın skorunu tek dokunuşla güncelle, hatalı puanı geri al.', 'Update both teams with one tap and take back a wrong point.'),
    spec: {
      schemaVersion: 1, title: t('Maç skoru', 'Match score'), mode: 'score', theme: 'midnight',
      fields: [number('ev', t('Ev sahibi', 'Home')), number('konuk', t('Konuk', 'Away'))],
      params: [], computed: [], summaries: [], rules: [],
      actions: [
        ...counter('ev', t('Ev sahibi', 'Home')), ...counter('konuk', t('Konuk', 'Away')),
        { id: 'yeni_mac', label: t('Yeni maç', 'New match'), confirm: true, steps: [
          { op: 'set', field: 'ev', value: 0 }, { op: 'set', field: 'konuk', value: 0 },
        ] },
      ],
    },
  },
  {
    id: 'is_tahsilati', category: t('İş', 'Work'),
    blurb: t('Saatlik ücretle iş bedelini hesapla, alınan ve beklenen ödemeleri izle.', 'Work out job fees by the hour, track paid and outstanding amounts.'),
    spec: records({
      title: t('İş ve tahsilat', 'Jobs and payments'), theme: 'paper',
      fields: [text('is_adi', t('İş adı', 'Job')), number('saat', t('Çalışma süresi (saat)', 'Hours worked')), number('ucret', t('Saatlik ücret (TL)', 'Hourly rate')), number('odenen', t('Alınan ödeme (TL)', 'Paid so far'))],
      params: [],
      computed: [
        { id: 'bedel', label: t('İş bedeli (TL)', 'Job fee'), formula: 'round(saat * ucret * 100) / 100' },
        { id: 'alacak', label: t('Kalan alacak (TL)', 'Outstanding'), formula: 'max(0, bedel - odenen)' },
      ],
      rules: [
        { when: 'odenen >= bedel + 1', label: t('Fazla ödeme', 'Overpaid'), tone: 'warn' },
        { when: 'bedel == 0', label: t('Bedel girilmedi', 'No fee yet'), tone: 'warn' },
        { when: 'alacak == 0', label: t('Ödendi', 'Paid'), tone: 'good' },
        { when: 'alacak > 0', label: t('Ödeme bekleniyor', 'Awaiting payment'), tone: 'warn' },
      ],
      summaries: [
        { id: 'tahsilat', agg: 'sum', of: 'odenen', label: t('Tahsil edilen (TL)', 'Total paid') },
        { id: 'beklenen', agg: 'sum', of: 'alacak', label: t('Beklenen ödeme (TL)', 'Total outstanding') },
      ],
    }),
  },
  {
    id: 'okuma_listesi', category: t('Günlük', 'Daily life'),
    blurb: t('Kitaplarında kaldığın sayfayı kaydet, bitirmek için gereken gün sayısını gör.', 'Save the page you are on and see how many days are left to finish.'),
    spec: records({
      title: t('Okuma listesi', 'Reading list'), theme: 'paper',
      fields: [text('kitap', t('Kitap adı', 'Book')), number('sayfa', t('Toplam sayfa', 'Total pages'), 1), number('okunan', t('Okunan sayfa', 'Pages read'))],
      params: [{ id: 'gunluk', label: t('Günlük sayfa hedefi', 'Pages per day'), value: 20, min: 1, max: 500 }],
      computed: [
        { id: 'kalan', label: t('Kalan sayfa', 'Pages left'), formula: 'max(0, sayfa - okunan)' },
        { id: 'gun', label: t('Tahmini gün', 'Days left'), formula: 'ceil(kalan / gunluk)' },
      ],
      rules: [
        { when: 'okunan > sayfa', label: t('Sayfayı kontrol et', 'Check the page'), tone: 'bad' },
        { when: 'kalan == 0', label: t('Bitti', 'Finished'), tone: 'good' },
        { when: 'kalan > 0', label: t('Devam ediyor', 'In progress'), tone: 'warn' },
      ],
      summaries: [
        { id: 'toplam', agg: 'sum', of: 'kalan', label: t('Kalan sayfa', 'Pages left') },
        { id: 'adet', agg: 'count', of: 'sayfa', label: t('Kitap sayısı', 'Books') },
      ],
    }),
  },
  {
    id: 'su_sayaci', category: t('Günlük', 'Daily life'),
    blurb: t('İçtiğin suyu bardak veya şişe ile ekle, gün başında sayacı sıfırla.', 'Add water by the glass or bottle, reset the counter each morning.'),
    spec: {
      schemaVersion: 1, title: t('Su sayacı', 'Water counter'), mode: 'score', theme: 'midnight',
      fields: [number('su', t('İçilen su (ml)', 'Water (ml)'))],
      params: [], computed: [], summaries: [], rules: [],
      actions: [
        { id: 'bardak', label: t('Bardak +200 ml', 'Glass +200 ml'), confirm: false, steps: [{ op: 'add', field: 'su', by: 200 }] },
        { id: 'sise', label: t('Şişe +500 ml', 'Bottle +500 ml'), confirm: false, steps: [{ op: 'add', field: 'su', by: 500 }] },
        { id: 'azalt', label: '−100 ml', confirm: false, steps: [{ op: 'add', field: 'su', by: -100 }] },
        { id: 'sifirla', label: t('Yeni gün', 'New day'), confirm: true, steps: [{ op: 'set', field: 'su', value: 0 }] },
      ],
    },
  },
]
