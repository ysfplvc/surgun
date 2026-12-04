import type { RunResult, Sample } from './run';

/**
 * GDD 17.1 hedef eğrilerinin otomatik denetimi.
 * Her denetim tüm tohumların sonuçlarına bakar ve geçti/kaldı döndürür.
 */

export interface CheckResult {
  name: string;
  target: string;
  actual: string;
  pass: boolean;
}

export function median(xs: number[]): number {
  const s = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (s.length === 0) return NaN;
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

function at(samples: Sample[], year: number): Sample | undefined {
  return samples.find((s) => s.year >= year - 1e-6);
}

function totalDeaths(s: Sample): number {
  return Object.values(s.deaths).reduce((a, b) => a + b, 0);
}

const pct = (x: number) => `%${(x * 100).toFixed(1)}`;

export function runChecks(byBot: Record<string, RunResult[]>, years: number): CheckResult[] {
  const results: CheckResult[] = [];
  const reasonable = byBot.reasonable ?? [];

  if (reasonable.length) {
    const extinct = reasonable.filter((r) => r.extinctAtYear !== null).length;
    results.push({
      name: 'Makul oyuncu: köy hayatta kalır',
      target: `${years} yılda hiçbir tohumda yok olmaz`,
      actual: `${reasonable.length - extinct}/${reasonable.length} tohumda hayatta`,
      pass: extinct === 0,
    });

    const growth = reasonable.map((r) => {
      const a = at(r.samples, 10);
      const b = at(r.samples, Math.min(60, years));
      if (!a || !b || a.population <= 0 || b.population <= 0) return NaN;
      return Math.pow(b.population / a.population, 1 / (b.year - a.year)) - 1;
    });
    const g = median(growth);
    results.push({
      name: 'Makul oyuncu: nüfus artışı (10.–60. yıl)',
      target: 'yıllık %1–4',
      actual: `medyan ${pct(g)}`,
      pass: g >= 0.01 && g <= 0.04,
    });

    const foodMonths = median(
      reasonable.flatMap((r) => r.samples.filter((s) => s.year >= 3).map((s) => s.foodMonths)),
    );
    results.push({
      name: 'Makul oyuncu: gıda stoğu (3. yıldan sonra)',
      target: '6–18 aylık tüketim (0,5–1,5 yıl)',
      actual: `medyan ${foodMonths.toFixed(1)} ay`,
      pass: foodMonths >= 6 && foodMonths <= 18,
    });

    const life = median(reasonable.map((r) => r.adultLifeExpectancy));
    results.push({
      name: 'Makul oyuncu: 16 yaşını görenlerin ortalama ömrü',
      target: '55–68 yıl',
      actual: `medyan ${life.toFixed(1)} yıl`,
      pass: life >= 55 && life <= 68,
    });

    const starvShare = median(
      reasonable.map((r) => {
        const last = r.samples[r.samples.length - 1]!;
        const total = totalDeaths(last);
        return total > 0 ? (last.deaths.starvation + last.deaths.cold) / total : 0;
      }),
    );
    results.push({
      name: 'Makul oyuncu: açlık + soğuk ölümleri',
      target: 'tüm ölümlerin %5\'inden az',
      actual: `medyan ${pct(starvShare)}`,
      pass: starvShare < 0.05,
    });

    const infant = median(
      reasonable.map((r) => {
        const last = r.samples[r.samples.length - 1]!;
        return last.births > 0 ? (last.deaths.infant + last.deaths.childbirth) / last.births : 0;
      }),
    );
    results.push({
      name: 'Makul oyuncu: bebek ve doğum ölümleri / doğum',
      target: '%10–25 (tarihe yakın ama acımasız değil)',
      actual: `medyan ${pct(infant)}`,
      pass: infant >= 0.1 && infant <= 0.25,
    });
  }

  const passive = byBot.passive ?? [];
  if (passive.length) {
    const declined = passive.filter((r) => {
      const s = at(r.samples, 30);
      return !s || s.population < r.samples[0]!.population;
    }).length;
    results.push({
      name: 'Pasif oyuncu: köy geriler',
      target: '30. yılda nüfus başlangıcın altında',
      actual: `${declined}/${passive.length} tohumda geriledi`,
      pass: declined === passive.length,
    });
  }

  const neglect = byBot.foodNeglect ?? [];
  if (neglect.length) {
    const starved = neglect.filter((r) => r.samples[r.samples.length - 1]!.deaths.starvation > 0).length;
    results.push({
      name: 'Gıda ihmalcisi: açlık yaşanır',
      target: 'tohumların çoğunda açlıktan ölüm görülür',
      actual: `${starved}/${neglect.length} tohumda`,
      pass: starved >= Math.ceil(neglect.length / 2),
    });
  }

  return results;
}
