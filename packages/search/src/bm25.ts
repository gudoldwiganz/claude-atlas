// BM25 nhỏ trong RAM (~500 món), gấp dấu tiếng Việt, tách tên gạch nối. Bắt tên riêng / viết tắt / số hiệu.
export const fold = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

const STOP = new Set(('a an the to for of in on at my me i we you it this that is are be do does how what which want need with and or not can '
  + 'please help use using get make some any la cai nao gi cho toi tim giup em anh minh muon can co mot nhung cac de va voi ve skill agent').split(' '));

export function tokens(s: string): string[] {
  return fold(s).split(/[^a-z0-9]+/).filter((t) => t.length > 1 && !STOP.has(t))
    .map((t) => (t.length > 4 ? t.replace(/(ing|ed|es|s)$/, '') : t));
}

export class BM25 {
  docs: Map<string, number>[] = [];
  len: number[] = [];
  df = new Map<string, number>();
  avg = 0;
  constructor(texts: string[], k1 = 1.4, b = 0.75) {
    this.k1 = k1; this.b = b;
    for (const t of texts) {
      const tf = new Map<string, number>();
      const tk = tokens(t);
      for (const w of tk) tf.set(w, (tf.get(w) ?? 0) + 1);
      for (const w of tf.keys()) this.df.set(w, (this.df.get(w) ?? 0) + 1);
      this.docs.push(tf);
      this.len.push(tk.length);
    }
    this.avg = this.len.reduce((a, b) => a + b, 0) / Math.max(1, this.len.length);
  }
  k1: number;
  b: number;
  /** Trả điểm + các chữ trùng cho từng tài liệu. */
  score(query: string): Array<{ i: number; score: number; matched: string[] }> {
    const q = [...new Set(tokens(query))];
    const N = this.docs.length;
    const out: Array<{ i: number; score: number; matched: string[] }> = [];
    this.docs.forEach((tf, i) => {
      let s = 0;
      const matched: string[] = [];
      for (const w of q) {
        const f = tf.get(w);
        if (!f) continue;
        const idf = Math.log(1 + (N - (this.df.get(w) ?? 0) + 0.5) / ((this.df.get(w) ?? 0) + 0.5));
        s += idf * (f * (this.k1 + 1)) / (f + this.k1 * (1 - this.b + (this.b * this.len[i]) / this.avg));
        matched.push(w);
      }
      if (s > 0) out.push({ i, score: s, matched });
    });
    return out.sort((a, b) => b.score - a.score);
  }
}
