import type { AppSpec, Field } from '../core/spec'

export interface Template {
  id: string
  category: 'Okul' | 'Para' | 'Spor' | 'İş' | 'Günlük'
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
    id: 'ders_notlari', category: 'Okul',
    blurb: 'Vize ağırlığını ve geçme notunu ayarla, ders ortalamalarını gör.',
    spec: records({
      title: 'Ders notları', theme: 'paper',
      fields: [text('ders', 'Ders'), number('vize', 'Vize', 0, 100), number('final', 'Final', 0, 100)],
      params: [
        { id: 'agirlik', label: 'Vize ağırlığı (%)', value: 40, min: 0, max: 100 },
        { id: 'baraj', label: 'Geçme notu', value: 60, min: 0, max: 100 },
      ],
      computed: [{ id: 'notu', label: 'Ders notu', formula: '(vize * agirlik + final * (100 - agirlik)) / 100' }],
      rules: [
        { when: 'notu >= baraj', label: 'Geçti', tone: 'good' },
        { when: 'notu < baraj', label: 'Kaldı', tone: 'bad' },
      ],
      summaries: [
        { id: 'ortalama', agg: 'avg', of: 'notu', label: 'Not ortalaması' },
        { id: 'en_dusuk', agg: 'min', of: 'notu', label: 'En düşük not' },
      ],
    }),
  },
  {
    id: 'deneme_netleri', category: 'Okul',
    blurb: 'Doğru ve yanlış sayılarını gir, denemelerdeki netlerini karşılaştır.',
    spec: records({
      title: 'Deneme netleri', theme: 'midnight',
      fields: [text('deneme', 'Deneme adı'), number('yanlis', 'Yanlış'), number('dogru', 'Doğru')],
      params: [
        { id: 'oran', label: 'Bir doğruyu götüren yanlış sayısı', value: 4, min: 1, max: 10 },
        { id: 'hedef', label: 'Net hedefi', value: 80, min: 1, max: 200 },
      ],
      computed: [
        { id: 'net', label: 'Net', formula: 'dogru - yanlis / oran' },
        { id: 'eksik', label: 'Hedefe kalan net', formula: 'max(0, hedef - net)' },
      ],
      rules: [
        { when: 'net >= hedef', label: 'Hedefe ulaştın', tone: 'good' },
        { when: 'net < hedef', label: 'Hedefin altında', tone: 'warn' },
      ],
      summaries: [
        { id: 'ortalama', agg: 'avg', of: 'net', label: 'Ortalama net' },
        { id: 'rekor', agg: 'max', of: 'net', label: 'En yüksek net' },
      ],
    }),
  },
  {
    id: 'aylik_butce', category: 'Para',
    blurb: 'Her ayın gelirinden giderleri çıkar, birikim hedefini takip et.',
    spec: records({
      title: 'Aylık bütçe', theme: 'midnight',
      fields: [text('ay', 'Ay'), number('gider', 'Gider (TL)'), number('gelir', 'Gelir (TL)')],
      params: [{ id: 'hedef', label: 'Aylık birikim hedefi (TL)', value: 1000, min: 0, max: 100000 }],
      computed: [{ id: 'bakiye', label: 'Kalan (TL)', formula: 'gelir - gider' }],
      rules: [
        { when: 'bakiye < 0', label: 'Açık var', tone: 'bad' },
        { when: 'bakiye < hedef', label: 'Hedefin altında', tone: 'warn' },
        { when: 'bakiye >= hedef', label: 'Hedefe ulaştın', tone: 'good' },
      ],
      summaries: [
        { id: 'toplam', agg: 'sum', of: 'bakiye', label: 'Toplam kalan (TL)' },
        { id: 'harcama', agg: 'avg', of: 'gider', label: 'Ortalama gider (TL)' },
      ],
    }),
  },
  {
    id: 'taksit_takibi', category: 'Para',
    blurb: 'Eşit taksitli alışverişlerinde kalan borcu ve aylık ödemeyi gör.',
    spec: records({
      title: 'Taksit takibi', theme: 'paper',
      fields: [text('alisveris', 'Alışveriş'), number('tutar', 'Taksit tutarı (TL)', 0.01), number('adet', 'Kalan taksit sayısı')],
      params: [],
      computed: [
        { id: 'borc', label: 'Kalan borç (TL)', formula: 'tutar * adet' },
        { id: 'aylik', label: 'Aylık ödeme (TL)', formula: 'min(borc, tutar)' },
      ],
      rules: [
        { when: 'adet == 0', label: 'Ödendi', tone: 'good' },
        { when: 'adet <= 1', label: 'Son taksit', tone: 'warn' },
        { when: 'adet > 1', label: 'Devam ediyor', tone: 'warn' },
      ],
      summaries: [
        { id: 'toplam', agg: 'sum', of: 'borc', label: 'Toplam borç (TL)' },
        { id: 'odeme', agg: 'sum', of: 'aylik', label: 'Aylık toplam (TL)' },
      ],
    }),
  },
  {
    id: 'kosu_gunlugu', category: 'Spor',
    blurb: 'Mesafeyi ve süreyi gir, koşu hızını hedefinle karşılaştır.',
    spec: records({
      title: 'Koşu günlüğü', theme: 'paper',
      fields: [text('kosu', 'Parkur veya tarih'), number('sure', 'Süre (dk)', 0.01), number('mesafe', 'Mesafe (km)', 0.01)],
      params: [{ id: 'hedef', label: 'Hedef hız (km/sa)', value: 10, min: 1, max: 40 }],
      computed: [{ id: 'hiz', label: 'Hız (km/sa)', formula: 'mesafe * 60 / sure' }],
      rules: [
        { when: 'hiz >= hedef', label: 'Hedefe ulaştın', tone: 'good' },
        { when: 'hiz < hedef', label: 'Hedefin altında', tone: 'warn' },
      ],
      summaries: [
        { id: 'toplam', agg: 'sum', of: 'mesafe', label: 'Toplam mesafe (km)' },
        { id: 'rekor', agg: 'max', of: 'hiz', label: 'En yüksek hız (km/sa)' },
      ],
    }),
  },
  {
    id: 'mac_skoru', category: 'Spor',
    blurb: 'İki takımın skorunu tek dokunuşla güncelle, hatalı puanı geri al.',
    spec: {
      schemaVersion: 1, title: 'Maç skoru', mode: 'score', theme: 'midnight',
      fields: [number('ev', 'Ev sahibi'), number('konuk', 'Konuk')],
      params: [], computed: [], summaries: [], rules: [],
      actions: [
        ...counter('ev', 'Ev sahibi'), ...counter('konuk', 'Konuk'),
        { id: 'yeni_mac', label: 'Yeni maç', confirm: true, steps: [
          { op: 'set', field: 'ev', value: 0 }, { op: 'set', field: 'konuk', value: 0 },
        ] },
      ],
    },
  },
  {
    id: 'is_tahsilati', category: 'İş',
    blurb: 'Saatlik ücretle iş bedelini hesapla, alınan ve beklenen ödemeleri izle.',
    spec: records({
      title: 'İş ve tahsilat', theme: 'paper',
      fields: [text('is_adi', 'İş adı'), number('saat', 'Çalışma süresi (saat)'), number('ucret', 'Saatlik ücret (TL)'), number('odenen', 'Alınan ödeme (TL)')],
      params: [],
      computed: [
        { id: 'bedel', label: 'İş bedeli (TL)', formula: 'round(saat * ucret * 100) / 100' },
        { id: 'alacak', label: 'Kalan alacak (TL)', formula: 'max(0, bedel - odenen)' },
      ],
      rules: [
        { when: 'odenen >= bedel + 1', label: 'Fazla ödeme', tone: 'warn' },
        { when: 'bedel == 0', label: 'Bedel girilmedi', tone: 'warn' },
        { when: 'alacak == 0', label: 'Ödendi', tone: 'good' },
        { when: 'alacak > 0', label: 'Ödeme bekleniyor', tone: 'warn' },
      ],
      summaries: [
        { id: 'tahsilat', agg: 'sum', of: 'odenen', label: 'Tahsil edilen (TL)' },
        { id: 'beklenen', agg: 'sum', of: 'alacak', label: 'Beklenen ödeme (TL)' },
      ],
    }),
  },
  {
    id: 'okuma_listesi', category: 'Günlük',
    blurb: 'Kitaplarında kaldığın sayfayı kaydet, bitirmek için gereken gün sayısını gör.',
    spec: records({
      title: 'Okuma listesi', theme: 'paper',
      fields: [text('kitap', 'Kitap adı'), number('sayfa', 'Toplam sayfa', 1), number('okunan', 'Okunan sayfa')],
      params: [{ id: 'gunluk', label: 'Günlük sayfa hedefi', value: 20, min: 1, max: 500 }],
      computed: [
        { id: 'kalan', label: 'Kalan sayfa', formula: 'max(0, sayfa - okunan)' },
        { id: 'gun', label: 'Tahmini gün', formula: 'ceil(kalan / gunluk)' },
      ],
      rules: [
        { when: 'okunan > sayfa', label: 'Sayfayı kontrol et', tone: 'bad' },
        { when: 'kalan == 0', label: 'Bitti', tone: 'good' },
        { when: 'kalan > 0', label: 'Devam ediyor', tone: 'warn' },
      ],
      summaries: [
        { id: 'toplam', agg: 'sum', of: 'kalan', label: 'Kalan sayfa' },
        { id: 'adet', agg: 'count', of: 'sayfa', label: 'Kitap sayısı' },
      ],
    }),
  },
  {
    id: 'su_sayaci', category: 'Günlük',
    blurb: 'İçtiğin suyu bardak veya şişe ile ekle, gün başında sayacı sıfırla.',
    spec: {
      schemaVersion: 1, title: 'Su sayacı', mode: 'score', theme: 'midnight',
      fields: [number('su', 'İçilen su (ml)')],
      params: [], computed: [], summaries: [], rules: [],
      actions: [
        { id: 'bardak', label: 'Bardak +200 ml', confirm: false, steps: [{ op: 'add', field: 'su', by: 200 }] },
        { id: 'sise', label: 'Şişe +500 ml', confirm: false, steps: [{ op: 'add', field: 'su', by: 500 }] },
        { id: 'azalt', label: '−100 ml', confirm: false, steps: [{ op: 'add', field: 'su', by: -100 }] },
        { id: 'sifirla', label: 'Yeni gün', confirm: true, steps: [{ op: 'set', field: 'su', value: 0 }] },
      ],
    },
  },
]
